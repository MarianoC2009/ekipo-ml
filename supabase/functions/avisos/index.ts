// Ekipo ML · función "avisos": guarda los móviles que quieren avisos y les manda las notificaciones.
// Las claves de los avisos se crean solas la primera vez y se guardan en la tabla push_keys (solo accesible desde aquí).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Solo la familia (usuario con sesión iniciada en la app)
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) return json({ error: 'no autorizado' }, 401);

  let { data: k } = await db.from('push_keys').select('pub,priv').eq('id', 1).maybeSingle();
  if (!k) {
    const v = webpush.generateVAPIDKeys();
    await db.from('push_keys').insert({ id: 1, pub: v.publicKey, priv: v.privateKey });
    k = { pub: v.publicKey, priv: v.privateKey };
  }

  const b = await req.json().catch(() => ({}));
  if (b.action === 'key') return json({ key: k.pub });
  if (b.action === 'sub' && b.sub?.endpoint) {
    await db.from('push_subs').upsert({ endpoint: b.sub.endpoint, sub: b.sub, who: b.who || '' });
    return json({ ok: true });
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
