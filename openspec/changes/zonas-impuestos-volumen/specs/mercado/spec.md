## ADDED Requirements

### Requirement: Riesgo por zona
El sistema SHALL indicar la zona de cada mercado. El plan de venta y el refinado SHALL usar solo ciudades reales (rutas azules y amarillas) mientras el jugador no active el riesgo; las comparaciones muestran todas, etiquetadas.

#### Scenario: Caerleon paga más
- **WHEN** Caerleon paga más que las ciudades reales y el riesgo está desactivado
- **THEN** el plan de venta no lo usa y avisa cuánto más se sacaría allí

#### Scenario: Viajes separados
- **WHEN** se listan los viajes de comercio
- **THEN** aparecen en grupos según la zona más peligrosa que exige la ruta

### Requirement: Impuestos del mercado
El sistema SHALL descontar 8 % por venta (4 % con premium) y 2,5 % por publicar una orden.

#### Scenario: Con premium
- **WHEN** el jugador marca que tiene premium
- **THEN** el impuesto de venta baja a 4 %

### Requirement: Demanda
El sistema SHALL mostrar las unidades vendidas al día cuando haya historial y avisar si la cantidad las supera.

#### Scenario: Historial no disponible
- **WHEN** la consulta de historial falla
- **THEN** la pantalla funciona y no muestra volumen
