# Albion_App_Joneshys

**Forja**: herramienta local para Albion Online: precios de recursos, inventario, plan de venta, viajes de comercio, refinado y builds. Uso personal; sin relación con Sandbox Interactive GmbH.

## Inicio rápido (Git Bash o WSL)
```bash
cd front
npm install
npm run catalog   # descarga y reduce el catálogo de ítems
npm run dev       # http://127.0.0.1:5173
```
`node_modules` depende del sistema: si instalas desde WSL, ejecuta desde WSL.

## Comandos
- `npm test` — pruebas y cobertura (`tests/output/front/coverage`)
- `npm run build` — comprobación de tipos y compilación

## Zonas e impuestos
Las zonas de riesgo y los impuestos salen de los datos del juego; ver `docs/adr/ADR-002-zonas-impuestos-volumen.md`.

## Fuentes de datos
- Catálogo: [ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps)
- Precios y volumen vendido: [Albion Online Data Project](https://www.albion-online-data.com) (aportados por jugadores; pueden estar desactualizados)
- Zonas e impuestos: ao-bin-dumps
- Iconos: servicio de imágenes oficial de Albion Online

`rea/` es un clon independiente que la app no usa.

## Tus capturas e inventario

Las capturas van en `front/public/capturas/` (con su `index.json`) y lo leído en ellas en `front/public/inventario.json`.
La app las carga sola cuando cambia `version` en `index.json`. Son datos tuyos: no van al repositorio y `npm run build` las quita de `dist/`.

## Dónde farmear y vender

- «Inventario → Farmear» usa `public/farm.json`; se regenera con `npm run farm`.
- Tras vender o refinar en el juego, pulsa «Ya lo vendí» o «Ya lo refiné» (se puede deshacer). El juego no permite leer tu inventario.
