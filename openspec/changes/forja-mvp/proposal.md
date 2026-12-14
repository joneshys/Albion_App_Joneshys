## Why
Se necesita una herramienta personal, local, para armar builds de Albion y saber cuánto cuestan.

## What Changes
- App nueva "Forja" (Vue 3 + Vite) que escucha solo en 127.0.0.1.
- Editor de builds, lista con filtros, importación/exportación JSON y coste por ciudad.

## Impact
- Código en `front/`. Sin backend ni base de datos.
- Fuentes externas: ao-bin-dumps (catálogo), render.albiononline.com (iconos), Albion Online Data Project (precios).
