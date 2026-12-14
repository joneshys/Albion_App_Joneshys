## Why
El jugador necesita saber qué riesgo tiene cada venta o viaje, cuánto le queda tras impuestos y si hay demanda.

## What Changes
- Mercados agrupados por zona de riesgo; por defecto solo zona azul.
- Impuestos reales del juego según tenga o no premium.
- Unidades vendidas al día en viajes y órdenes.

## Impact
- `front/src/lib/{zones,settings,history}.ts`, Panel, Recursos, Inventario y Refinar.
- Nueva consulta al historial de Albion Online Data Project.
