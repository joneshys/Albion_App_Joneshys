# ADR-001: SPA local sin backend

**Contexto:** herramienta de un solo usuario, solo en localhost.

**Opciones:** (a) HTML/JS sin dependencias; (b) Vue 3 + Vite; (c) Vue + FastAPI + MongoDB.

**Decisión:** (b), con datos en `localStorage` y exportación JSON.

**Descartado:** (a) el editor y los filtros piden manejo de estado; (c) no hay cuentas ni datos compartidos.

**Consecuencias:** las builds viven en un navegador; el respaldo es la exportación. Compartir con el gremio exigiría un backend.
