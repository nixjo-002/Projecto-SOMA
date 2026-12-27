# ¿Puede Mi Negocio atender a quien elabora, revende o presta servicios?

Auditoría local del 27 de diciembre de 2026 sobre la revisión `b602602e`. Se revisaron la APK, la tienda web y las reglas de la API. El alcance fue el flujo de negocio, desde el alta hasta el cobro. Se usaron casos simulados y pruebas de lógica. No se crearon ventas reales ni se modificaron datos.

## Alcance vigente · Repostería y preparaciones

El trabajo actual se limita a negocios que elaboran lo que venden. La reventa y los servicios con cita quedan aplazados. Las propuestas de recorridos mixtos de esta auditoría se conservan como antecedentes.

Cada negocio mantiene su propio identificador, permisos y datos. La actividad `preparations` determina el recorrido de ese negocio. Dos reposterías siguen teniendo inventarios, recetas, clientes y movimientos separados. Se conserva el límite actual de un negocio propio por titular.

- Las nuevas altas desde la app envían la actividad al crear el negocio. El servidor consulta la actividad del negocio autenticado al guardar productos. Los productos requieren una receta y no admiten vínculos de reventa con compras.
- Una compra por unidades, por ejemplo una docena de huevos, abastece el inventario. Desde el comprobante se puede continuar a Recetas. Una receta permite definir varias presentaciones y vender lo ya preparado o tomar pedidos.
- Aplicar la migración `1798332600000_business-preparations` antes de actualizar la API. Los negocios anteriores y las altas de clientes antiguos sin actividad mantienen su comportamiento. La migración no clasifica negocios por nombre ni por historial.
- La demo local `backend/scripts/seed-phone-workshop.ts` asigna el perfil a Dulce Taller en la cuenta ficticia prevista. Se detiene si encuentra productos sin receta. En una demo limpia, repetir la carga mantiene seis recetas y ocho productos. Si ya existe alguna receta con el nombre de las tres del ejemplo compuesto, la carga omite ese conjunto para evitar vínculos accidentales.

### Encargos sobre productos guardados · actualización local

En Ventas → Tomar pedido → Productos, elegir primero la presentación habitual. La opción «Crear otra combinación de torta» queda debajo para quienes quieran registrar una receta diferente.

1. Probar una torta de doce porciones a $28. El adicional se registra por unidad. Con un adorno de $3 y un recargo de $5, el cliente paga $33. Con dos tortas paga $66. El campo de cobro vacío conserva el precio base. Este gasto puntual no consume existencias ni registra una compra.
2. Elegir un cliente o anotar un nombre provisional, una fecha tentativa, las indicaciones y una imagen. Guardar solo la cotización y volver a buscarla por cliente. Abrir la foto en el historial. Al retomar, verificar los datos y confirmar cliente y hora. Un nombre provisional necesita registro o selección antes de confirmar. La fecha tentativa no reserva agenda.
3. Cambiar el precio de la harina de Dulce Taller de $1,65 a $3,30 manteniendo proveedor, unidad y presentación. En una nueva cotización el costo pasa de $13,18 a $13,59. Con el adorno pasa a $16,59 y la ganancia prevista a $16,41. Comparar con la receta guardada. Si cambia el costo mientras se revisa, recalcular antes de guardar. Verificar que el encargo anterior sigue igual.
4. Al preparar, comprobar la referencia y ajustar el costo total del adicional si cambió. El monto se incluye una sola vez, separado de los gastos por tanda y del valor de los sobrantes.

La migración `1798332700000_business-quote-photo` debe preceder al cambio de API. La referencia JPEG se guarda en la cotización y se consulta bajo demanda desde el negocio autenticado. No se añade a la galería pública. El flujo admite una referencia y un concepto adicional por cotización. Para decoraciones distintas se requieren encargos separados.

### Revisión del encargo cotidiano · antecedentes en af4c409c

La repostera ya vende una torta de vainilla con chocolate para doce personas. Una clienta escribe por WhatsApp y pide rosas lilas. El punto de partida en la app es **Ventas → Tomar pedido → Productos → elegir la torta guardada**. El botón «Torta por encargo» abre el proceso de definir una combinación y puede desviar a quien solo quiere anotar un detalle.

| Momento | Qué permite hoy | Dónde hay fricción |
| --- | --- | --- |
| Responder la consulta | Elegir el producto, cambiar cantidad o precio y revisar el cálculo. | La cotización se guarda antes de elegir cliente. Si se sale en ese punto, queda el cálculo sin las indicaciones ni el cliente elegido. |
| Personalizar | Anotar decoración, dedicatoria y entrega en el pedido. | Los campos específicos dependen de que la receta tenga usos registrados. Una torta antigua puede tener solo notas generales. En este formulario no encontré cómo adjuntar la foto que envió la clienta. |
| Añadir un adorno de pago | Cambiar el precio de venta o incluir el insumo en una receta. | Escribir «adorno de $3» deja el costo igual. Subir el precio solo cambia la venta. Adaptar la receta y guardar otro producto para un único encargo añade trabajo y registros al catálogo. |
| Confirmar y cobrar | Elegir cliente, día y hora, revisar disponibilidad y registrar el anticipo tras confirmar. | Guardar la cotización aún no reserva el horario. Conviene distinguir una consulta de un encargo confirmado al volver a la app. |
| Comprar y preparar | Compras muestra faltantes de pedidos confirmados. Al preparar se pueden corregir consumos, minutos y gastos. | Registrar el gasto al final sirve para medir el resultado, pero llega tarde para decidir cuánto cobrar. |
| Entregar y revisar | Consultar cobros, saldo y diferencia entre costo previsto y real. | La ganancia calculada al cotizar es una estimación. El anticipo reduce el saldo y no cambia el costo. |

**Prueba local reproducible en una copia de Dulce Taller.** Desde los servicios de la API, cotizar una unidad de $28, guardar «Rosas lilas», agendar y registrar $10 en efectivo. Se comprobó un saldo de $18 y se conservaron las seis recetas y los ocho productos. El costo estimado fue $13,18 con empaque. La prueba manual de servicios llegó hasta el anticipo. Se revisaron las pantallas en código y pasaron 288 pruebas móviles de negocio y 38 de integración de negocio con PostgreSQL. Queda medir el recorrido completo en un teléfono.

**Diferencia de costos reproducida.** Después de guardar el encargo, registrar otra oferta de harina del mismo proveedor, unidad y presentación, de $1,65 a $3,30. Para una torta, la revisión de reposición calculó $13,59 y una simulación nueva del producto guardado siguió mostrando $13,18. La harina pertenece al bizcocho. La revisión actualiza las recetas internas para estimar reposición, mientras que el aviso de precios anteriores y el selector al cotizar recorren los ingredientes directos. Ambos costos tienen usos distintos. Si hay que reponer la harina, la estimación de ganancia baja de $14,82 a $14,41. El precio pagado por las existencias puede ser diferente.

**Prioridad para el próximo ajuste.** Mostrar en la cotización nueva cuándo cambia el costo de reponer ingredientes de las preparaciones internas, con la cantidad pedida y el motivo de la diferencia. Mantener intactos presupuestos y pedidos anteriores. Después, probar un adicional exclusivo del pedido con costo y cobro separados. Por ejemplo, un adorno de $3 cobrado a $5 debería dejar la venta en $33 y el costo previsto en $16,18 sobre la base guardada, sin duplicar el producto ni volver a sumar el gasto al preparar. Es un criterio de aceptación pendiente.

Referencias de revisión en `mobile/src/business` (`OrderStart.tsx`, `Editor.tsx`, `cake.ts`, `OrderSheet.tsx`, `Purchases.tsx`, `RunSheet.tsx`) y `backend/src/businesses` (`businesses.service.ts`, `price-review.ts`, `orders.service.ts`).

### Prueba de montaje de una torta

Abrir la receta «Torta de vainilla con chocolate» y revisar un bizcocho y nueve porciones de crema. La crema rinde doce. Al pasar a revisión se debe incluir una tanda completa de crema, mostrar tres porciones sobrantes y sumar 55 minutos de trabajo y 85 de espera. El montaje aporta 20 minutos de esos 55. Cambiar la cobertura de 3 a 7 porciones y conservar 6 para el relleno, con un total de 13, debe mostrar dos tandas y 11 porciones sobrantes. Cerrar sin guardar debe conservar la receta original y el inventario.

La vista previa usa los precios guardados al crear cada receta y supone producción desde cero. No descuenta existencias. Una preparación utilizada en varios pasos se calcula con la demanda total de su versión. Las fracciones rápidas solo se ofrecen cuando equivalen a porciones enteras.

### Tortas por encargo

1. En Ventas → Tomar pedido → Productos, elegir «Crear otra combinación de torta». Se necesita al menos una receta guardada. Se puede crear una combinación o adaptar una torta guardada con otro nombre. Las recetas compuestas anteriores sin distribución por uso siguen funcionando como recetas normales.
2. Seleccionar el rendimiento y las cantidades del bizcocho, relleno, cobertura y adicionales. Las porciones indican cuántas personas alcanza a servir una torta. Al cambiar ese número en una torta con cantidades registradas, comparar la propuesta con la receta actual. Fijar los adornos que se usan una sola vez. Aplicar la propuesta o conservar todas las cantidades. Revisar insumos, montaje, instrucciones y tiempos de la copia.
3. Registrar como insumo los adornos comprados que tengan costo. Los importes se calculan con las preparaciones e insumos elegidos. La misma versión de crema puede tener varios usos que se suman antes de redondear a tandas.
4. Continuar al producto y verificar la presentación completa preseleccionada. Añadir empaque, precio y cantidad de tortas. Revisar la cotización antes de elegir cliente y entrega.
5. Para repetir el mismo producto elegirlo directamente en Nuevo pedido. Decoración, dedicatoria y entrega se guardan juntas en las indicaciones de ese pedido, con un límite total de 500 caracteres. No modifican el precio. Confirmar que aparecen en el pedido y al preparar, y que no se copian al siguiente.

El campo opcional `uses` se guarda en los componentes existentes de la receta y en la cotización. La API valida que la suma coincida con la cantidad del componente. Actualizar la API antes de probar con la APK. No se requiere una migración adicional.

### Cambio de tamaño en Dulce Taller

En una demo limpia, adaptar la torta de vainilla con chocolate de 12 a 18 personas. Verificar que SOMA proponga 2 bizcochos, 9 porciones de relleno y 5 de cobertura. Se redondea hacia arriba cada uso porque la receta solo admite cantidades enteras. La crema pasa de una a dos tandas, con 10 porciones sobrantes. En la base de prueba, la revisión con las cantidades propuestas dio $22,45 antes del empaque, 90 minutos de trabajo y 170 de espera. El montaje mantiene sus 20 minutos. La original conserva su costo de $11,98.

Volver a 12 antes de guardar y comprobar que reaparezcan 1, 6 y 3. Mientras está abierto el editor, cada fila conserva su proporción previa al redondeo. Una edición manual fija una referencia nueva para esa fila. Los bloqueos de cantidad solo duran durante la edición. El cálculo no infiere dimensiones del molde ni modifica los tiempos o el texto de las instrucciones.

## Estado verificado en `a58166a6` · 27 de diciembre de 2026

**Descartar la propuesta de otro panel financiero.** Caja y Resultados ya cubren las preguntas planteadas para quien trabaja por cuenta propia. La [auditoría de primeros días](auditoria-gestion-principiantes.md) ya los distinguía en los pasos 10 y 11. Los cambios `8be4c608` y `c12d0704` también documentan esa separación.

La reventa inmediata de artículos por unidad ya conecta compra, inventario, costo y cobro. El primer punto del plan histórico está parcialmente resuelto. La venta directa con costo manual (`421fe435`), el consumo de lotes vinculados (`749ef606`) y el acceso desde el comprobante (`a58166a6`) cubren situaciones distintas. Esta comprobación no valida reservas, encargos web ni servicios con cita.

### Qué reutilizar

En **Más**, bajo **Finanzas**, se encuentran Caja y Resultados. [Navegación](../../mobile/src/business/navigation.ts) define las secciones y [Mi Negocio](../../mobile/src/app/socio/negocio.tsx) monta ambos paneles.

| Pregunta del dueño | Dónde se resuelve | Qué representa |
|---|---|---|
| ¿Cuánto vendí y cuánto gané? | Resultados → Ventas | Ventas entregadas en el mes. Del margen se descuentan gastos, pérdidas, costos de cancelaciones y ajustes comerciales. Si faltan costos, se indica resultado parcial. |
| ¿Cuánto dinero tengo? | Caja → Hoy | Saldo registrado, incluidos cobros por transferencia y aportes. No equivale al efectivo físico. |
| ¿Cuánto quedaría libre? | Caja → Hoy | Resta todas las cuentas pendientes de pago y compras previstas para siete días. Excluye cobros futuros. Se muestra si hay importes que reservar. |
| ¿Quién me debe y a quién debo? | Caja → Cuentas | Saldos de clientes y obligaciones con proveedores. Los pedidos permiten consultar la venta y registrar el cobro. |
| ¿Qué pasa esta semana? | Caja → Flujo | Proyección por fechas con entradas previstas. Una deuda posterior al período puede reducir el importe libre sin aparecer en el flujo semanal. |
| ¿Cómo saco dinero para mí? | Caja → Hoy → Registrar movimiento → Retiro personal | Advierte si compromete pagos y rechaza retiros superiores al saldo. Un retiro reduce caja y conserva la ganancia. |
| ¿Cómo reviso el mes? | Caja → Mes | Movimientos y cierre. Resultados → Ventas también resume las entradas y salidas para explicar la diferencia con la ganancia. |

### Prueba local de una tienda nueva

| Operación | Resultado verificado |
|---|---|
| Aportar $100. Recibir 20 camisetas a $5, pagar $40 y dejar $60 para el 10 de enero de 2030. Volver al inicio antes de crear la ficha. | La guía propone «Crear mi primera receta» con un ejemplo de brownies. |
| Vincular la referencia a un producto de $8 sin empaque. Vender y cobrar tres unidades. Registrar $4 de transporte. | Ventas de $24, costo de $15, margen bruto de $9 y ganancia de $5. Quedan 17 camisetas valoradas en $85. |
| Consultar Caja sin compras previstas. | $100 − $40 + $24 − $4 = $80. Al reservar los $60 pendientes quedan $20 libres. |
| Retirar $25 y luego intentar retirar otros $56. | El primer retiro deja $55, un faltante de $5 y la misma ganancia de $5. El servidor rechaza el segundo por superar el saldo. |

### Hallazgos por prioridad

1. **La guía pierde la intención al salir de Compras.** `firstSale` recibe referencias y desconoce las existencias recibidas. Con una referencia y sin productos ni recetas avanza al paso de elaboración. [Inicio](../../mobile/src/business/BusinessHome.tsx) ofrece «Vender sin receta» como alternativa secundaria. La prueba de aceptación es salir del comprobante, volver al inicio y poder retomar la referencia recibida con las acciones existentes de crear o vincular. Si también puede ser un insumo, dejar elegir su uso. Verificar que no se repita la compra ni se fuerce la reventa.
2. **«Cobros hasta hoy» puede interpretarse como dinero recibido.** El acceso abre saldos por cobrar. Probar «Por cobrar hasta hoy» con una entrega de $9 y un abono de $3. La persona debe identificar los $6 pendientes y encontrar los $3 recibidos en Caja.
3. **Hay dos lugares para consultar movimientos mensuales.** Mantener el contexto de ganancia en [Resultados](../../mobile/src/business/InsightsPanel.tsx) y usar [Caja](../../mobile/src/business/CashPanel.tsx) como detalle de referencia. Antes de quitar información, comprobar si se puede pasar al mismo mes sin perder la selección. En el caso ensayado no se observó un cobro duplicado.

La primera incidencia se reprodujo con datos reales de prueba. Las otras dos son hipótesis de usabilidad pendientes de observación en teléfono. Para reabrir una propuesta, identificar primero la tarea que falla, la ruta existente y un caso que permita comprobar la diferencia.

**Alcance de la validación.** PostgreSQL local con datos sintéticos, servicios de [inventario](../../backend/src/businesses/inventory.service.ts), [caja](../../backend/src/businesses/cash.ts) y [resultados](../../backend/src/businesses/insights.ts), y funciones móviles `firstSale`, `forecast`, `monthlyExpenses` y `monthlyResult`. Pasaron 274 pruebas de lógica móvil de negocio y 38 de integración de negocio y suscripciones. La advertencia visual del retiro se revisó en código. El ensayo de movimientos llamó directamente a los servicios. Se retiraron los datos temporales.

## Decisión original en `b602602e` · Referencia histórica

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

## Orden de trabajo y pruebas de aceptación originales en `b602602e`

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
