# ADR-002: Zonas de riesgo, impuestos reales y volumen vendido

**Contexto:** las cifras mezclaban ciudades de riesgo distinto, ignoraban impuestos y no decían si había demanda. La web oficial y la wiki rechazan la lectura automática (HTTP 403), así que se usan los datos públicos del juego.

**Fuentes (consultadas el 13-12-2026)**
| Dato | Fuente |
|---|---|
| Color de cada zona y sus salidas | `ao-bin-dumps/cluster/world.json` (`@type`, `exits`) |
| Reglas de PvP por color | `ao-bin-dumps/localization.json`, `@OPEN_WORLD_PVP_INFO_TEXT` |
| Impuesto 8 %, publicar 2,5 % | `ao-bin-dumps/gamedata.json`, `MarketPlace.TaxValues` |
| Premium paga 50 % menos | `localization.json`, `@DID_YOU_KNOW_MARKETPLACE_DESCRIPTION` |
| Unidades vendidas al día | `/api/v2/stats/history` de Albion Online Data Project |

**Resultado del cálculo de rutas** (camino de menor riesgo sobre `world.json`): entre las cinco ciudades reales existe siempre un camino solo azul, pero la ruta más corta cruza de 1 a 11 mapas amarillos; cualquier ruta a Caerleon cruza amarilla y roja. (Corrección: la primera versión presentaba las rutas reales como solo azules.) Brecilien no tiene salida por el mundo abierto (se entra por brumas y caminos).

**Decisión**
- Tres grupos de mercado: ciudades reales (azul y amarilla), roja (Caerleon) y brumas (Brecilien). Ningún mercado está en zona amarilla; la fuente no tiene precios de zona negra.
- Las recomendaciones usan solo ciudades reales salvo que el jugador active el riesgo.
- Los grupos están fijos en `src/lib/zones.ts`; si el juego cambia el mapa, se repite el cálculo.

**Límites:** el riesgo es el de la ruta a pie; no contempla transporte pagado ni eventos. Los impuestos salen del volcado base del juego.
