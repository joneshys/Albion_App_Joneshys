## ADDED Requirements

### Requirement: Gestión local de builds
El sistema SHALL permitir crear, editar, borrar, filtrar, exportar e importar builds guardadas en el navegador.

#### Scenario: Arma a dos manos
- **WHEN** se elige un arma a dos manos
- **THEN** la mano secundaria queda vacía y deshabilitada

#### Scenario: Importación no válida
- **WHEN** el archivo importado no cumple el formato
- **THEN** el sistema muestra un error y no cambia las builds guardadas

### Requirement: Coste por ciudad
El sistema SHALL mostrar el coste de la build en cada ciudad usando el precio mínimo de venta.

#### Scenario: Falta un precio
- **WHEN** una ciudad no tiene precio para alguna pieza
- **THEN** su total se marca como incompleto y no compite como la más barata
