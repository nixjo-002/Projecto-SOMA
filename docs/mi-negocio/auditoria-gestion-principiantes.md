# Mi negocio · Primeros días de una panadería

26 de diciembre de 2026 · Revisión local de `b73a721c`

**La guía sirve para vender por encargo desde cero.** La dificultad aparece al empezar con algo ya hecho, como una bolsa abierta, pan horneado o una venta que se canceló. Resolvería primero esas situaciones. Añadir explicaciones a cada formulario seguiría obligando a la persona a traducir su realidad al orden de los módulos.

## Qué se comprobó

Se renderizó el inicio de gestión sin datos en un navegador a 360 × 740 con los componentes de móvil, datos ficticios y sustitutos para dependencias nativas. Se ejecutaron las funciones de navegación, agenda, consumo y saldos con casos controlados, además de las 212 pruebas de negocio de móvil. El resto del recorrido se inspeccionó en código. Las dudas de la persona principiante son hipótesis de usabilidad. Queda pendiente observar a una persona real en Android. No se registraron operaciones ni se probó el servidor en esta revisión.

Solo se revisó la gestión interna. Quedaron fuera la presencia digital, el reconocimiento de documentos, los planes y otros módulos de SOMA.

## Recorrido de primera venta

Ejemplo para repetir la sesión con una persona nueva. Cada fila describe una tarea en sus propias palabras. La última columna propone cómo comprobar la mejora.

| Tarea | Observación actual | Criterio de éxito |
| --- | --- | --- |
| 1. Abro mi panadería | En la vista inicial veo el paso 1 de 5, un ejemplo, dos caminos de inicio y los costos habituales. La primera acción destaca, pero «Registrar un ingrediente» abre «Registrar precio». | Antes de guardar puedo decir si cambiarán mis existencias o mi dinero. |
| 2. Ya tengo harina en casa | El precio sirve para calcular recetas. Inventario ofrece registrar una compra y dar de baja lotes. Falta una entrada clara para una bolsa abierta al empezar. | Puedo registrar los 750 g que quedan, revisar su valor y comprobar que la apertura no genera un pago ni una deuda nueva. |
| 3. Compro otra bolsa a crédito | La revisión distingue recepción, salida de caja y saldo. Una orden al proveedor pendiente y una compra independiente pueden coexistir. | Sé cuándo recibir una orden existente. Una bolsa de $2 con abono de $0,50 entra una sola vez y deja $1,50 pendientes. |
| 4. Hago 12 panes | La receta separa rendimiento, ingredientes, preparación, costos y revisión. El paquete admite tamaños rápidos. La receta pide cantidades en la unidad base y la pérdida en porcentaje. | Puedo indicar medio kilo sin convertirlo mentalmente. Si pesé 500 g y aproveché 450 g, puedo dejar que SOMA calcule la pérdida. |
| 5. Trabajo en casa | La ayuda calcula mi hora y reparte servicios. Todavía debo estimar qué parte de la factura corresponde al negocio y cuántas tandas preparo. | Si desconozco el gas, puedo continuar y distinguir en el precio final un costo pendiente de un costo realmente nulo. |
| 6. Vendo cajas de cuatro | Puedo reutilizar una receta. También puedo crear un producto sin receta que luego no aparece al elegir un producto para un pedido. | Al guardar sé si ya se puede vender. Desde el selector puedo vincular la receta pendiente y volver a mi pedido. |
| 7. Me piden dos cajas | La cotización cobra la preparación completa cuando corresponde. El desglose explica el costo, pero la primera pregunta es qué pasa con los panes restantes. | Veo juntos 8 panes pedidos, 12 por preparar y 4 restantes, con su tratamiento previsto. Distingo precio por caja y total. |
| 8. El cliente confirma | El flujo por encargo calcula inicio, fin y entrega, detecta conflictos y permite registrar anticipos aparte. | Puedo confirmar una entrega futura y explicar cuánto he cobrado, aunque aún no haya producido. |
| 9. Empiezo a hornear | Un faltante bloquea la revisión del consumo y ofrece una compra. Tener otra presentación registrada puede no cubrirlo. | Antes de comprar veo cuál es el ingrediente requerido, qué hay disponible y si puedo revisar una alternativa compatible. |
| 10. Entrego y cobro después | El inicio distingue entregas pendientes de cobro y pedidos en curso. Caja distingue lo recibido de lo previsto. | Tras entregar $9 y cobrar $3 encuentro los $6 en «Por cobrar» y puedo abrir el pedido correspondiente. |
| 11. Cierro el día | Caja y Resultados tienen propósitos distintos. La compra completa modifica el dinero y el consumo influye en el costo de producción. | Puedo explicar por qué comprar una bolsa de $2 y usar 250 g de 1 kg deja $1,50 de ingrediente si no hay otras pérdidas. |

## Casos reproducidos y prioridad

### 1. Empezar con existencias y resolver faltantes

Con una receta que pide 250 g de la oferta A, `consumptionBalances` informó un faltante de 250 g tanto sin lotes como con 1 kg de la oferta B. Con 1 kg de A quedaron 750 g. La prueba distingue identificadores y no establece que A y B sean equivalentes. En Compras hay sustitución al comprar. En preparación el acceso destacado ante un faltante es «Registrar compra».

**Propuesta.** Preguntar «¿Ya lo tenías o lo acabas de comprar?» al empezar. Separar apertura de inventario, compra y consulta de precios. Ante un faltante, mostrar primero si hay otras existencias candidatas y pedir confirmación de equivalencia, unidad y costo. Mantener la trazabilidad del lote y evitar registrar dos veces un gasto.

### 2. Vender algo ya preparado

A las 10:00 de Ecuador, una entrega para las 10:00 con 60 minutos de trabajo y cero de espera posterior genera inicio a las 09:00. `startsInPast` devuelve verdadero. La pantalla deshabilita confirmar ese horario. La restricción es coherente para un encargo futuro. No encontré una vía de mostrador en el recorrido revisado.

**Propuesta.** Al vender, distinguir «Ya está listo» y «Lo voy a preparar». La primera ruta necesita definir de qué producción sale el producto y cuánto queda. Validar que vender cuatro panes de una tanda ya descontada no vuelva a consumir harina ni duplique el ingreso.

### 3. Recuperarse de una cancelación

Al añadir el único pedido con estado cancelado, `firstSale` dejó de mostrar la guía y `unusedQuotes` devolvió cero opciones. En el historial sigue existiendo «Ver pedido». La persona conserva sus datos, pero pierde el próximo paso sugerido.

**Propuesta.** Mostrar «Crear otro pedido con estos datos» desde el cancelado. Revisar precio y disponibilidad de nuevo, sin copiar anticipos, consumos ni fecha antigua. Conservar el historial original.

### 4. Evitar que un producto parezca perdido

Con una receta y un producto sin vínculo, la guía sí ofrece «Vincular una receta». El selector de nuevo pedido filtra los productos sin receta. Cuando ya existe otro producto listo, la indicación general deja de explicar la ausencia del pendiente.

**Propuesta.** En la búsqueda, mostrar también coincidencias pendientes con «Falta vincular receta». Al completar el vínculo, conservar cantidad y búsqueda.

## Referencias y siguiente validación

- Inicio y cancelación en `mobile/src/business/navigation.ts`, `BusinessHome.tsx`, `orders.ts` y `mobile/src/app/socio/negocio.tsx`.
- Precios, recetas y presentaciones en `Editor.tsx`, `RecipeEditor.tsx`, `CostGuide.tsx`, `ProductStart.tsx`, `OrderStart.tsx` y `Result.tsx`.
- Existencias y pagos en `InventoryPanel.tsx`, `inventory.ts`, `RunSheet.tsx`, `Purchases.tsx`, `PurchasePaymentFields.tsx`, `OrderSheet.tsx`, `CashPanel.tsx` e `InsightsPanel.tsx`.

En una sesión con datos de demostración, entregar las tareas sin nombrar botones. Antes de cada confirmación, pedir a la persona que anticipe qué cambiará en inventario, caja y deudas. Registrar la primera duda, retrocesos y operaciones duplicadas. Repetir con un pedido cancelado y una venta inmediata. Las pruebas automatizadas comprueban cálculos y estados, pero la comprensión se debe observar.
