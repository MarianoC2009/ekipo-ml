# Ekipo ML

Calendario de turnos familiar: semanas de lunes a domingo repartidas por colores, cambios de semana con motivo, meses repartidos por días, citas y notas.

- Web estática para GitHub Pages (`index.html`, sin compilación).
- Los datos se guardan en Supabase (tabla `estado`, ver `setup.sql`) y solo se leen tras entrar con la contraseña de la familia.
- `config.js` lleva la URL del proyecto y la clave pública (publishable) de Supabase, pensada para ir en el navegador.
