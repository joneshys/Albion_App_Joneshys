# Plan

## Sprint 1: MVP
### ✅ Completado
- [x] Script de catálogo
- [x] Editor y lista de builds
- [x] Coste por ciudad
- [x] Pruebas con cobertura de líneas y sentencias >= 90 %

## Sprint 2: Recursos
- [x] Sección de recursos con precios por ciudad
- [x] E2E y accesibilidad de Recursos
- [x] Panel con ventas y oportunidades entre ciudades

## Pendiente
- [x] Selector de ítems de Builds: agrupar por modelo, filtrar por tipo y abrirlo superpuesto
- [x] Comparar vender crudo contra refinar (recetas del juego)
- [ ] Revisión visual de Builds en 375, 768 y 1280 px
- [ ] Probar el cálculo de coste de Builds con precios reales

## Backlog
- [x] Crudo o refinado con recetas del juego
- [x] Plan de venta por ciudad (vender ya / publicar orden)
- [x] Planificador de viaje de comercio con capital disponible
- [x] Zonas de riesgo, impuestos del juego y volumen vendido (ADR-002)
- [ ] Peso de la carga por montura en los viajes
- [ ] Qué niveles de recurso aparecen en cada zona, para recolectar
- [x] Mi inventario: cargar cantidades y calcular dónde vender
- [ ] Habilidades y pasivas por pieza
- [ ] Calculadora de crafteo

## Deuda técnica
- Cobertura sobre 90 % en sentencias, ramas, funciones y líneas. Revisión independiente (Vera/Raven) pendiente.
- 5 avisos moderados de `npm audit`, solo en dependencias de desarrollo (`@vue/test-utils`).
