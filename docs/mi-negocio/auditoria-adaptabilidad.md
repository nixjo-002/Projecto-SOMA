# ¿Puede Mi Negocio atender a quien elabora, revende o presta servicios?

Auditoría local del 27 de diciembre de 2026 sobre la revisión `b602602e`. Se revisaron la APK, la tienda web y las reglas de la API. El alcance fue el flujo de negocio, desde el alta hasta el cobro. Se usaron casos simulados y pruebas de lógica. No se crearon ventas reales ni se modificaron datos.

## Decisión recomendada

El primer cambio debería permitir que alguien compre una camiseta, la venda y vea cuántas quedan. Hoy puede guardar la camiseta y cobrarla, pero esos dos pasos no conectan la compra con la salida de mercancía. Es el caso más corto para validar inventario, costo y caja sin exigir una receta.

En el alta se podrían marcar varias actividades y modificarlas después. La selección ordenaría las herramientas y los ejemplos. Cada artículo tendría su propia forma de venta. La falta de receta por sí sola es ambigua. Puede corresponder a mercancía, un servicio o una elaboración que aún se está configurando.

## Recorridos observados

| Caso | Lo que sí funciona | Primer obstáculo operativo |
|---|---|---|
| Elaboro pan | Receta, rendimiento, costos, producto, cotización, pedido, preparación y entrega. La venta inmediata puede consumir porciones ya preparadas. | Para un taller que fabrica artículos, «ingrediente», «porción» y «receta» pueden resultar confusos aunque el cálculo por lotes le sirva. |
| Revendo camisetas | Se puede registrar sin receta y cobrar al entregar, indicando el costo de cada unidad. | Las unidades recibidas de un proveedor se vinculan a una oferta. La venta busca existencias de una receta. La vía de costo manual deja el inventario intacto. |
| Ofrezco una consulta | Hay contactos, agenda, cobros y una plantilla web Estudio. Se puede representar un cobro inmediato con costo manual positivo. | Falta una ficha con precio y duración que permita cotizar, publicar y reservar una cita sin ingredientes. La plantilla conserva el formulario de entrega. |
| Combino pan, camisetas y consultas | La lógica del carrito inmediato admite líneas de existencias preparadas y de costo manual juntas. | El pedido y el selector web dejan fuera los artículos sin receta. Una sola actividad obligatoria por negocio impediría representar esta combinación. |

## Hallazgos por paso

1. **Alta e inicio.** [BusinessDto](../../backend/src/businesses/dto/business.dto.ts) solicita el nombre. [navigation.ts](../../mobile/src/business/navigation.ts) agrupa Productos, Compras e Inventario bajo Producción. Su guía de primera venta parte de ingrediente, receta, producto, cotización y pedido. [BusinessHome](../../mobile/src/business/BusinessHome.tsx) ofrece empezar con ingredientes o recetas. Incluso con una camiseta guardada y ninguna oferta, la guía propone anotar un precio de ingrediente.
2. **Alta de producto.** [ProductStart](../../mobile/src/business/ProductStart.tsx) oculta la alternativa bajo «Aún no tengo la receta». [Editor](../../mobile/src/business/Editor.tsx) ofrece vincular después. [La API](../../backend/src/businesses/businesses.service.ts) admite la receta vacía al guardar, pero la exige para calcular una cotización. La reventa queda presentada como configuración incompleta.
3. **Compra y existencias.** [La importación de facturas](../../backend/src/businesses/invoice.ts) crea lotes asociados a ofertas. [counterChoices](../../mobile/src/business/counterSale.ts) suma existencias por receta y las convierte en unidades por presentación. [El servidor](../../backend/src/businesses/counter-sale.ts) también busca lotes por receta. Que el nombre coincida entre una compra y un artículo nunca garantiza que sean el mismo producto.
4. **Venta inmediata.** [Agenda](../../mobile/src/business/Agenda.tsx) permite «Vender ahora» cuando hay productos. [CounterSaleSheet](../../mobile/src/business/CounterSaleSheet.tsx) llama «Preparado fuera de SOMA» al camino sin existencias. [El contrato](../../backend/src/businesses/dto/inventory.dto.ts) requiere un costo unitario positivo para ese camino. El servidor registra una venta entregada y cobrada por completo, con cliente de mostrador y costo manual más empaque. Ese flujo no cubre encargos con anticipo ni ventas a crédito.
5. **Cotizaciones y pedidos.** [guidance.ts](../../mobile/src/business/guidance.ts) filtra lo cotizable y dirige a crear o vincular recetas. [OrderStart](../../mobile/src/business/OrderStart.tsx) reproduce la condición. [businesses.service.ts](../../backend/src/businesses/businesses.service.ts) requiere ingredientes o componentes para crear la receta. Una consulta de 45 minutos carece de una ruta propia. [price-review.ts](../../backend/src/businesses/price-review.ts) también omite productos sin receta al revisar costos.
6. **Presencia digital.** [choices](../../mobile/src/business/catalog.ts) exige receta para nuevas selecciones. [CatalogService](../../backend/src/businesses/catalog.service.ts) comprueba la misma condición al guardar y vuelve a buscar la receta al revisar solicitudes. [Store](../../frontend/src/app/catalogo/%5Bcode%5D/Store.tsx) cambia el título y la llamada a la acción en Estudio, pero sigue solicitando una entrega. Quitar el filtro de la APK por sí solo produciría una página que el servidor rechaza.
7. **Cumplimiento y cobro.** [OrdersService](../../backend/src/businesses/orders.service.ts) calcula el inicio antes de la entrega y usa preparación, listo y entregado. Para una cita a las 15:00 de 45 minutos el intervalo esperado es 15:00–15:45, no 14:15–15:00. [SaleSheet](../../mobile/src/business/SaleSheet.tsx) aplica una entrega conjunta y [RequestSupplies](../../mobile/src/business/RequestSupplies.tsx) espera una lista de ingredientes. Una operación mixta necesita separar lo que se prepara, se aparta o se agenda antes de prometer disponibilidad.

## Orden de trabajo y pruebas de aceptación

| Prioridad | Cambio propuesto | Cómo saber que funciona |
|---|---|---|
| 1 | Alta adaptable y primer flujo de reventa completo. Usar «¿Qué vendes?» con varias respuestas. Al crear, distinguir elaboración, reventa y servicio. Habilitar cada recorrido cuando funcione de extremo a extremo. | Recibir 10 camisetas a $7 y vender 2 a $12. Quedan 8, el cobro es $24, el costo de venta $14 y el margen bruto $10 sin otros costos. La deuda al proveedor, si la hay, se conserva. Reintentar no duplica la salida. |
| 2 | Extender cotización, catálogo y encargos a la mercancía. Identificar cada variante y su unidad de venta. | Una talla agotada no consume otra. Dos clientes no pueden reservar la última unidad a la vez. Cancelar libera la reserva y entregar descuenta una sola vez. |
| 3 | Ficha de servicio con duración, precio, costos opcionales y disponibilidad. Distinguir costo desconocido de cero explícito. | Publicar y solicitar la consulta de 45 minutos sin receta. Impedir solapamientos, admitir reprogramación y registrar el anticipo sin mover inventario. |
| 4 | Pedidos mixtos y resultados. Mantener una sola vista del cliente y distinguir el estado de cada línea. | Una venta con elaboración, mercancía y servicio refleja sus costos y cantidades sin duplicar cobros. Si no se puede coordinar una entrega y una cita, explicar la separación antes de aceptar. |

**Compatibilidad.** Mantener los importes, ventas, cotizaciones y revisiones históricas. Conservar la experiencia de elaboración para quien ya la usa. Pedir clasificación al editar artículos ambiguos, sin crear recetas ficticias ni deducir el tipo por nombre. Cambiar la actividad visible debe conservar el acceso a operaciones pendientes y al historial. Los permisos de planes y presencia digital se siguen comprobando por separado.

## Evidencia y límites

- 52 pruebas móviles existentes y cuatro comprobaciones temporales de lógica en Vitest. Se verificaron la selección de pan con receta, la venta manual de camisetas, la exclusión de la consulta y el armado del carrito mixto. Estas comprobaciones no ejecutaron el cobro en PostgreSQL.
- 29 pruebas de servidor en cuatro suites de costos, producción, pedidos y validación de catálogo. El resultado describe el comportamiento actual. Las pruebas de aceptación propuestas aún no están implementadas.
- No se validaron interfaces en teléfono físico, sincronización de una tienda real ni una transacción completa con base de datos en esta auditoría.

Para repetir las suites existentes desde la raíz del repositorio:

```bash
(cd mobile && npm test -- navigation.test.ts counterSale.test.ts guidance.test.ts catalog.test.ts orders.test.ts)
(cd backend && npm test -- --runInBand src/businesses/orders.service.spec.ts src/businesses/production.spec.ts src/businesses/costing.spec.ts src/businesses/dto/catalog.dto.spec.ts)
```

## Avance local · Panel para quien trabaja por cuenta propia

Al crear un negocio, la aplicación ofrece empezar por una venta directa, calcular un costo de elaboración o registrar una compra. Las opciones se pueden combinar. No se exige declarar un sector. La barra inferior muestra Productos mientras no hay recetas. El directorio conserva el acceso a Recetas y deja Mi equipo al final del menú.

Para probar el recorrido de reventa, crear un producto llamado Camiseta con precio de $8,50 y empaque de $0,15. Abrir Vender desde su ficha, indicar tres unidades y costo de compra de $5,25 por unidad. Antes de confirmar deben aparecer $25,50 de venta, $16,20 de costo y $9,30 de diferencia. Revisar también el caso de pérdida y el de costo igual al precio. Al cancelar, comprobar que la caja sigue igual.

La venta directa con costo manual sigue requiriendo el costo en cada operación. No consume existencias ni vincula automáticamente un producto a las compras de su proveedor. Para cotizaciones y pedidos programados aún hace falta una receta. El siguiente cambio de gestión debe resolver el vínculo explícito entre el artículo comprado y el vendido antes de automatizar la salida de inventario.

## Reventa vinculada a compras · Segunda entrega local

La migración `1798332500000_business-resale.ts` agrega una referencia opcional a la oferta de compra del mismo negocio. No completa vínculos por nombre ni modifica ventas existentes. Aplicarla antes de actualizar el servidor y la aplicación. La reversión se bloquea si alguna versión de producto conserva el vínculo.

1. En Compras, registrar Camiseta azul en unidades. Si cada pieza se compra por separado, indicar una unidad por paquete, 20 unidades recibidas y $100 en total.
2. En Productos, crear o editar un producto de venta directa. En «¿De dónde sale el costo?» elegir el artículo y proveedor registrados. Fijar el precio en $8 y dejar el empaque a cero.
3. Abrir Vender, indicar tres unidades y revisar la venta. Deben aparecer $24 de cobro, $15 de costo y $9 de ganancia. La revisión no descuenta unidades.
4. Confirmar después de cobrar y entregar. Verificar que quedan 17 unidades con valor de $85. Usar Reponer desde la ficha para recibir otro lote del mismo artículo, indicando el importe real aunque haya cambiado.

Cada unidad vendida descuenta una unidad comprada. Se usan primero los lotes con vencimiento más cercano, excluyendo los caducados. Las referencias distintas conservan saldos independientes. Dos productos que señalan la misma referencia comparten las existencias. El costo incluye el empaque y las salidas alimentan la sugerencia de reposición de las últimas cuatro semanas.

El vínculo cubre ventas inmediatas de artículos por unidad. Si el proveedor o la presentación cambian y se crea otra referencia, sus lotes quedan separados. El modo manual sigue disponible para artículos sin vínculo. Los pedidos programados y las cotizaciones aún requieren receta.

## De la compra a la venta · Acceso desde el comprobante

La respuesta de compra manual y de factura incluye `received` con la referencia de inventario, las unidades y los centavos reales de cada línea recibida por unidad. Si una línea se asignó a un artículo existente, se devuelve el destino del lote. No hay migración adicional. La app también admite respuestas anteriores sin este campo.

En **Compras**, después de guardar una compra o importar una factura, revisar **Artículos recibidos**. Las líneas de una misma referencia se suman. Dos referencias con el mismo nombre permanecen separadas.

- Para un artículo nuevo, pulsar **Crear producto para vender** y comprobar nombre, referencia, empaque y precio. El precio de venta se deja en blanco hasta que la persona lo indique o acepte la sugerencia.
- Si ya se vende con costo manual, usar **Vincular a un producto existente**. Solo aparecen productos actuales de una unidad sin receta ni vínculo. Verificar el nombre y el precio antes de confirmar. Las ventas anteriores conservan su costo.
- Si la referencia ya tiene un producto, comprobar que aparece **Vender**. Cuando hay varios, usar **Ver productos** para elegir. El comprobante sigue visible al guardar cada ficha hasta salir de Compras.

La sugerencia usa el costo medio de esta compra y el empaque por unidad. Divide el costo entre 0,70 y redondea el precio hacia arriba al centavo para un margen del 30 %. Con costo de $5 y sin empaque ofrece $7,15. El costo final depende de los lotes efectivamente consumidos. Pagar la deuda del proveedor es una operación independiente de cobrar al cliente.
