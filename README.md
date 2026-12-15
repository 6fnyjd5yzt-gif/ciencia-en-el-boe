# Ciencia en el BOE

Dashboard web estático para consultar publicaciones del BOE relacionadas con ciencia, investigación, innovación, universidades, educación superior, personal investigador y técnico.

## Despliegue

Este repositorio incluye un workflow de GitHub Actions para publicar el dashboard en GitHub Pages. En Settings → Pages, selecciona **GitHub Actions** como fuente.

## Datos

La web consulta Supabase con una clave publicable. La importación diaria requiere configurar `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en Settings → Secrets and variables → Actions. Nunca incluyas la clave service role en el código público.

La sincronización diaria está programada para las 08:00 (Europe/Madrid). La fuente de datos es la API oficial de datos abiertos del BOE.