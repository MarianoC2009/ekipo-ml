// Ekipo ML · función "avisos": guarda los móviles que quieren avisos, manda las notificaciones
// y, cada 15 minutos (llamada desde pg_cron), los recordatorios de las citas.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const NAMES: Record<string, string> = { A: 'Agustín', N: 'Natalia', M: 'Mariano' };
const pad = (n: number) => String(n).padStart(2, '0');

// Hora de Madrid → instante real (UTC)
function madrid(day: string, time: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = (time || '09:00').split(':').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', timeZoneName: 'shortOffset' })
    .formatToParts(guess).find((p) => p.type === 'timeZoneName')?.value || 'GMT+1';
  const h = Number((off.match(/GMT([+-]\d+)/) || [])[1] || 1);
  return new Date(guess.getTime() - h * 3600000);
}
// De quién es el turno ese día (igual que en la app)
function ownerOf(data: any, day: string): string {
  const days = data.days || {}, free = data.free || {}, weeks = data.weeks || {};
  if (day in days) return days[day] || '';
  if (free[day.slice(0, 7)]) return '';
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return weeks[`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`] || '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let { data: k } = await db.from('push_keys').select('pub,priv,cron').eq('id', 1).maybeSingle();
  const b = await req.json().catch(() => ({}));

  // Recordatorios de citas (pg_cron)
  if (b.action === 'cron') {
    if (!k || !k.cron || req.headers.get('x-cron') !== k.cron) return json({ error: 'no autorizado' }, 401);
    webpush.setVapidDetails('mailto:avisos@ekipoml.app', k.pub, k.priv);
    const { data: st } = await db.from('estado').select('data').eq('id', 1).maybeSingle();
    const data = st?.data || {};
    const { data: subs } = await db.from('push_subs').select('endpoint,sub,who,lead,scope');
    const now = Date.now();
    let sent = 0;
    for (const [day, list] of Object.entries<any[]>(data.events || {})) {
      for (const ev of list || []) {
        const at = madrid(day, ev.t).getTime();
        if (at < now || at > now + 8 * 86400000) continue;
        const owner = ownerOf(data, day);
        for (const s of subs || []) {
          // scope = "mine;1440,60" → solo mis días; avisos 1 día y 1 hora antes (minutos)
          const [sc, ls] = String(s.scope || 'mine').split(';');
          const leads = ls !== undefined ? ls.split(',').map(Number).filter((n) => n > 0) : (Number(s.lead ?? 24) ? [Number(s.lead ?? 24) * 60] : []);
          if (sc === 'mine' && s.who && owner && s.who !== owner) continue;
          // el aviso más cercano ya alcanzado (no repetir los anteriores si se activó tarde)
          const due = leads.filter((m) => now >= at - m * 60000).sort((a, b) => a - b)[0];
          if (!due) continue;
          const key = `${s.endpoint}|${day}|${ev.t || ''}|${ev.x}|${due}`.slice(0, 900);
          const { error } = await db.from('push_sent').insert({ k: key });
          if (error) continue; // ya avisado
          const left = Math.max(1, Math.round((at - now) / 60000));
          const falta = left >= 1440 ? `en ${Math.round(left / 1440)} día(s)` : left >= 60 ? `en ${Math.round(left / 60)} h` : `en ${left} min`;
          const [y, m, d] = day.split('-');
          const body = `${ev.x} · ${falta}\n${Number(d)}/${Number(m)}${ev.t ? ' a las ' + ev.t : ''}${owner ? ' · le toca a ' + NAMES[owner] : ''}`;
          await webpush.sendNotification(s.sub, JSON.stringify({ title: '📅 Cita de mamá', body, k: day })).then(() => sent++)
            .catch(async (e: { statusCode?: number }) => {
              if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
            });
        }
      }
    }
    await db.from('push_sent').delete().lt('at', new Date(now - 30 * 86400000).toISOString());
    return json({ ok: true, sent });
  }

  // Resto: solo la familia (usuario con sesión iniciada en la app)
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) return json({ error: 'no autorizado' }, 401);
  if (!k) {
    const v = webpush.generateVAPIDKeys();
    await db.from('push_keys').insert({ id: 1, pub: v.publicKey, priv: v.privateKey });
    k = { pub: v.publicKey, priv: v.privateKey, cron: null };
  }
  if (b.action === 'key') return json({ key: k.pub });
  if (b.action === 'sub' && b.sub?.endpoint) {
    const row: Record<string, unknown> = { endpoint: b.sub.endpoint, sub: b.sub, who: b.who || '' };
    if (b.lead !== undefined) row.lead = b.lead;
    if (b.scope) row.scope = b.scope;
    let { error } = await db.from('push_subs').upsert(row);
    if (error) ({ error } = await db.from('push_subs').upsert({ endpoint: b.sub.endpoint, sub: b.sub, who: b.who || '' }));
    return json({ ok: !error });
  }
  if (b.action === 'unsub' && b.endpoint) {
    await db.from('push_subs').delete().eq('endpoint', b.endpoint);
    return json({ ok: true });
  }
  if (b.action === 'send') {
    webpush.setVapidDetails('mailto:avisos@ekipoml.app', k.pub, k.priv);
    const { data: subs } = await db.from('push_subs').select('endpoint,sub,who');
    const payload = JSON.stringify({ title: String(b.title || 'Ekipo ML').slice(0, 80), body: String(b.body || '').slice(0, 300), k: b.k || '' });
    const to = (subs || []).filter((s) => s.endpoint !== b.except && (!b.by || s.who !== b.by));
    await Promise.all(to.map((s) => webpush.sendNotification(s.sub, payload).catch(async (e: { statusCode?: number }) => {
      if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
    })));
    return json({ ok: true, sent: to.length });
  }
  return json({ ok: false });
});
