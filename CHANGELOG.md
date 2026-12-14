# Changelog

Formato [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Unreleased]
### Añadido
- Forja 0.1.0: editor de builds, lista con filtros, importación y exportación JSON.
- Coste por ciudad y ciudad más barata por pieza, con antigüedad del dato.
- Catálogo generado desde ao-bin-dumps.
- Sección Recursos: madera, piedra, mineral, fibra y piel, crudos y refinados, con precio de compra y venta por ciudad en una tabla comparativa.
- Panel de inicio: quién paga más por cada recurso y oportunidades de compra y venta entre ciudades.
- Selector de ítems superpuesto: un modelo por fila, filtro por tipo y nivel; nivel y encantamiento por casilla.
- Búsqueda de builds por nombre o por cualquier pieza.
- Mi inventario: importar o cargar a mano recursos y ver cuánto valen por ciudad.
- Crudo o refinado: compara con las recetas del juego.
- Quiero vender: plan por ciudad que compara vender ya contra publicar orden.
- Inventario en dos pestañas: Vender (un solo viaje por defecto) y Mis recursos.
- Móvil: filtros y listas plegables, controles táctiles de 44 px; Recursos abre en Vender; Refinar muestra primero el resultado; oportunidades ordenadas por plata.
- Panel: cada oportunidad es un viaje completo con tu plata y tu carga (cuánto compras, gastas, recibes y ganas).
- Zonas de riesgo: cada mercado indica si es azul/amarilla, roja o brumas; cada viaje muestra los mapas amarillos de la ruta; los viajes se separan por zona y la venta y el refinado usan solo ciudades reales salvo que se active el riesgo.
- Impuestos del juego ya descontados (8 %, 4 % con premium; 2,5 % por publicar) en viajes, venta y refinado.
- Rutas segura y rápida entre ciudades reales y Caerleon, con cada mapa y su color, en viajes y en el plan de venta. Brecilien no tiene ruta fija.
- Viajes: cuando vender ya no alcanza (habitual en refinados), se completan con viajes publicando orden, separados y avisados.
- Inventario: venta segura y no segura lado a lado, cada una con su mejor ciudad; botón para cargar lo leído de las capturas.
- Interfaz: barra de navegación con iconos (abajo en móvil), respuesta táctil, lista de venta con iconos y totales, siluetas en las ranuras de Builds y mensaje claro en Refinar cuando no conviene refinar.
- Corregidas las etiquetas de zona montadas en Recursos en móvil.
- Inventario: pestaña «Qué hacer» con la mejor jugada para lo que tienes: a qué ciudad ir, qué refinar, qué vender ya y qué publicar, y cuánto ganas de más.
- Inventario: aparecen los bancos de las siete ciudades, aunque estén vacíos, con la forma de llenarlos.
- «Qué hacer» agrupa los consejos por ciudad (con opción de un solo viaje): qué llevar a cada una y qué hacer allí.
- Consejos de refinado sobre tu inventario: qué refinar y en qué ciudad (con su bono de devolución, verificado en los datos del juego), qué poner, dónde vender y qué no refinar.
- Corregido: lo que solo se vende fuera de la ruta ya no aparece como «sin precio»; se indica la ciudad y el importe. La ganancia por foco se compara con lo que harías sin él.
- Pestaña «Farmear»: para cada recurso crudo que tienes, las mejores zonas azules, amarillas y rojas, con distancia desde tu ciudad, nodos y probabilidad de encantados («npm run farm» actualiza los datos).
- Botones «Ya lo vendí», «Vendí todo lo de…» y «Ya lo refiné»: actualizan el inventario (y el foco) y se pueden deshacer.
- Vistas compactas: se ve el resumen y el detalle se abre al tocar.
- Escribes cuánto foco (concentración) tienes y se reparte donde cada punto deja más; cada consejo dice cuántas fabricar con foco y cuántas sin él.
- Cada consejo compara el precio con la media a la que de verdad se vendió en 7 días (historial de la API) y avisa si una orden pide de más.
- Capturas plegadas; aviso cuando lo que vas a vender está en varios sitios; «Volver al anterior» sobrevive a recargar y actualizar capturas no toca otros sitios.
- «Quién paga más» muestra cuánto tienes de cada recurso y dónde.
- La compilación ya no incluye las capturas ni el inventario del jugador.
- Inventario separado por sitio: personaje y banco de cada ciudad, con su valor; se puede mover cada recurso y vender solo lo de un sitio.
- Inventario: las capturas nuevas se cargan solas (con opción de volver al anterior) y se muestran en la pantalla.
- «Quién paga más» ya no recomienda un precio de más de un día si hay uno reciente, y en los empates junta los recursos en una misma ciudad.
- Sin conexión o ante una respuesta rota del servicio de precios se muestra un aviso en español (antes, texto en inglés o pantalla rota).
- El catálogo de Builds solo se descarga al abrir Builds; cada pestaña tiene su título y la barra móvil ya no tapa el elemento enfocado.
- «Quién paga más» dice a qué ciudad llevar cada recurso, cuánto saca de ventaja a la siguiente, y compara las cinco ciudades reales en una tabla.
- Panel más corto: tres viajes por zona con «Ver más»; zonas roja y brumas plegadas. Se recuerda tu ciudad de origen.
- «Quién paga más» y «Mis recursos» usan ciudades reales y avisan aparte lo que pagan fuera.
- Los avisos ya no se ocultan mientras se consultan precios; el volumen vendido se refresca cada 30 minutos.
- Unidades vendidas al día en viajes y órdenes.
- Tema visual nuevo y navegación Recursos / Builds.
- Pruebas E2E en 375, 768 y 1280 px con revisión automática de accesibilidad.

### Corregido
- La pantalla de Builds quedaba visible al estar en otra sección.
