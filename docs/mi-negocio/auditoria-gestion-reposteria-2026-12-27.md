# Mi negocio · Auditoría de gestión de una repostería independiente

27 de diciembre de 2026 · Revisión local de `f788e808` · Android y PostgreSQL

## Seguimiento de las correcciones locales

El dictamen y las cifras de las secciones posteriores corresponden a la versión auditada antes de los cambios. La revisión posterior cubrió los ocho hallazgos en el entorno local. La migración `1798332900000_business-operations` añade los vínculos de gastos, el historial de recogida y el motivo de las nuevas salidas por cobro. Los cierres y los movimientos anteriores conservan sus importes.

| Caso | Comportamiento después del cambio | Verificación |
| --- | --- | --- |
| G1 | Al terminar la preparación o desde Caja se puede seleccionar un gasto anterior de un período abierto. Si cubre una parte, solo queda pendiente la diferencia. Se comprueban negocio, estado e importe bajo bloqueo. Una coincidencia de valor nunca vincula movimientos automáticamente. | PostgreSQL. En los cuatro recorridos de la prueba de rosas el resultado es $6,85. Incluye pago nuevo, vínculo al terminar, vínculo posterior y pago parcial. No se admite aplicar un gasto mayor que el adicional pendiente. |
| G2 | La cotización compara pérdida de sobrantes y aprovechamiento. Indica si ya hay porciones suficientes para una venta inmediata. | Redmi. Se ven juntos −$10,39 y +$1,47 para una porción de $2,75. |
| G3 | En venta directa se puede usar una estimación editable de receta sin empaque o abrir la preparación elegida. La estimación reparte el costo entre todo el rendimiento. | Redmi y pruebas móviles. La porción sugiere $1,08 y suma $0,20 de empaque. La entera sugiere $12,94 antes del empaque. |
| G4 | El panel y Saldos indican «Por cobrar hasta hoy». | Redmi con $0 pendientes. |
| G5 | La compra manual admite fecha de compra y vencimiento independientes. El pago inicial usa el día de la compra. | Redmi y PostgreSQL. Se rechazan fechas imposibles, futuras, meses cerrados y vencimiento anterior a la compra. |
| G6 | Nuevo pedido permite cargar páginas anteriores de cotizaciones aun con la primera agotada. El buscador filtra las páginas cargadas. | Pruebas de navegación y paginación con 51 registros. |
| G7 | Un pedido individual en preparación o listo admite cambiar la recogida manteniendo los tiempos de producción. Se conserva el historial. | Redmi y PostgreSQL. Se probó un segundo cambio y se rechazó una edición desactualizada. |
| G8 | La devolución, la corrección y el reembolso definitivo se identifican en los movimientos nuevos. Caja muestra bruto y neto cuando hay salidas de cobros. | Prueba de corrección de $20 de efectivo a transferencia y pruebas de movimientos individuales y agrupados. Los registros antiguos sin motivo quedan sin clasificar. |

Pasaron 531 pruebas móviles, 51 del servidor y 31 de integración en seis suites, además de los controles de tipos, lint móvil, lint de archivos modificados del servidor, compilación del servidor y exportación Android. Para repetir la ejecución de integración de esta revisión, añadir `|-catalog` al grupo de selección del comando al final. Los recorridos financieros completos se ejecutaron con datos temporales. Queda pendiente observar la prueba sin ayuda con una persona nueva.

## Dictamen inicial

**Dictamen.** El flujo habitual de un pedido se puede completar. Antes de confiar el cierre mensual a una persona que empieza, corregiría la imputación de adicionales comprados por adelantado. Antes de ampliar la interfaz, probaría dos decisiones con usuarios nuevos. ¿Cuánto gano si vendo una sola porción? ¿Qué debo registrar si la torta ya está hecha?

## Alcance y límites

- **Teléfono.** En el Redmi con datos de demostración recorrí el panel, ventas, saldos, selección de productos, revisión de precio de torta entera y porción, venta inmediata, inventario, compra al contado y a crédito hasta la vista previa, y flujo de caja. Salí antes de guardar. No registré cobros, compras, entregas ni cierres en la cuenta del móvil.
- **Base local.** Creé negocios temporales mediante las pruebas de integración, desde el estado sin negocio hasta entrega, cancelación y cierre. Las pruebas usan servicios y PostgreSQL, sin pulsar cada pantalla. Se eliminan los usuarios de prueba. La prueba de cierre sitúa los movimientos de prueba en un mes terminado.
- **Lógica y lectura.** Revisé las rutas, restricciones y textos de la aplicación. Simulé la perspectiva de una persona principiante. Falta observar a una persona nueva sin instrucciones, completar el alta en un teléfono limpio, probar interrupciones de red durante el guardado y medir con historiales grandes. No se evaluaron presencia digital, planes, grupos ni finanzas personales. La importación se revisó desde los datos leídos hasta su efecto en caja, sin medir de nuevo la precisión del reconocimiento de fotos.
- **Resultado técnico.** Pasaron 528 pruebas móviles de toda la APK y la comprobación de tipos, 51 pruebas de servidor seleccionadas por `businesses` y 24 pruebas en cinco suites de integración. Un ensayo adicional aislado confirmó el defecto G1. Que el ensayo reproduzca el error no significa que se haya corregido.

## Recorrido desde cero

| Paso | Lo que quiero hacer | Observación y evidencia |
| --- | --- | --- |
| 01 | Abrir mi repostería | Base y lectura. Se parte sin negocio, se crea con nombre y se consultan los datos del propietario. La guía de preparaciones organiza ingrediente, receta, producto, cotización y pedido. |
| 02 | Saber cuánto cobrar por mi trabajo | Lectura y pruebas. Se guardan valores habituales de hora y servicios. Las recetas anteriores conservan sus valores. El editor avisa si se deja el trabajo sin valorar. Conviene mostrar el efecto en una receta concreta al cambiar los valores. |
| 03 | Registrar harina que ya tengo | Base y lectura. Precio de referencia, existencia inicial y compra son acciones distintas. Una bolsa inicial aporta inventario sin inventar deuda ni pago. Mantener las rutas «Ya tengo ingredientes» y «Hice una compra». |
| 04 | Comprar, importar o pedir al proveedor | Teléfono y base. Con 2,5 kg y un paquete de 1 kg, la vista previa mostró 3,5 kg. Al cambiar a crédito mostró salida de $0. La compra manual presenta una limitación de fecha, G5. |
| 05 | Pagar una parte y el resto después | Base. Una factura de $7,01 con $3,01 pagados dejó $4 pendientes. Los pagos asignados a sus dos líneas sumaron $2,15 y $0,86. Un abono de $1,50 dejó $2,50 pendientes. Se distingue lo encargado de lo recibido. |
| 06 | Preparar una receta y aprovechar otra guardada | Base y lectura. Se separan tiempo activo y espera, rendimiento, insumos y servicios. Las pruebas cubren relleno compartido, actualización de precios y conservación de presupuestos. Registrar una decoración pagada antes de preparar sigue siendo peligroso, G1. |
| 07 | Vender entera, porción o caja | Teléfono y base. Se distinguen iconos, porciones y precios. Dos presentaciones pueden consumir la misma tanda sin gastar dos veces los ingredientes. Falta continuidad entre cotización y venta directa, G3. |
| 08 | Cotizar sin confirmar un pedido | Teléfono. La entera de $28 se desglosó en bizcocho $5,68, crema $5,76, montaje $1,50 y empaque $1,20. Costo $14,14 y ganancia estimada $13,86. El detalle expandible es útil. En la porción cambia el supuesto de rentabilidad, G2. |
| 09 | Recuperar un presupuesto y confirmar cliente | Base y lógica. El contacto se guarda con el pedido incluso si se reintenta. Las cotizaciones anteriores conservan su precio. El acceso desde «Nuevo pedido» depende de la página cargada, G6. |
| 10 | Elegir hora y organizar el trabajo | Base y lectura. Se detectan reservas simultáneas. Se puede reprogramar un pedido individual confirmado. Una vez iniciada la producción ya no existe la misma acción, G7. |
| 11 | Producir y terminar | Base. Se comprueban lotes, caducidad, concurrencia, costo real y sobrantes. Se puede producir sin pedido y vender después sin volver a descontar ingredientes. |
| 12 | Cobrar, entregar o cancelar | Teléfono y base. Un pedido listo y pagado seguía visible en entregas, correctamente. El reintento del anticipo no duplicó el cobro. Se exige devolver lo recibido para cancelar. La guía vuelve al presupuesto si el único pedido fue cancelado. |
| 13 | Vender algo que tengo hecho | Teléfono. La opción «Vender ahora» permite venta directa sin descontar existencias. Si falta el lote, pide costo manual aun teniendo receta. Ver G3. |
| 14 | Ver lo que entró, salió y falta cobrar | Teléfono y lógica. Entraron $63, de los que $58 fueron cobros y $5 aporte personal. Salieron $20,80 por retiro de $20 y adorno de $0,80. Con apertura de $0 quedaron $42,20. El panel marcaba $0 por cobrar. Ver G4 y G8. |
| 15 | Cerrar el mes y revisar incidencias | Base. En el escenario entregado, $15 de entradas menos $5 de salidas dieron $10 en caja y $9 de resultado. En el cancelado, $5 de anticipo y $10 de salidas dieron −$5 en caja y −$6 de resultado. El reembolso posterior conservó el cierre histórico. G1 demuestra un camino alternativo que falla. |

## Hallazgos por prioridad y pruebas de aceptación

### G1 · Alta · Un adorno comprado antes de terminar puede reducir dos veces la ganancia

**Reproducido en PostgreSQL.** Tomé el escenario «usa el precio comprado» de `backend/test/business-inventory-db.e2e-spec.ts`. En una copia temporal registré «Rosas» como gasto general de $3 antes de iniciar, omití el pago vinculado posterior, conservé los $3 de costo real del adicional al terminar y cerré con otro gasto de $0,50.

| Mismo pedido de $12 | Pago vinculado al terminar | Pago general antes de empezar |
| --- | ---: | ---: |
| Costo real con rosas incluidas | $4,65 | $4,65 |
| Gastos generales que suma el cierre | $0,50 | $3,50 |
| Resultado guardado | **$6,85** | **$3,85** |

Hay una sola salida por las rosas en cada recorrido. El segundo cierre vuelve a descontar el gasto del resultado. En `mobile/src/business/cash.ts`, `payableExtras` exige costo final y estado listo, entregado o cancelado. El servidor en `backend/src/businesses/cash.ts` exige esa misma coincidencia. Una compra anticipada queda fuera del vínculo. Si el negocio la anota como gasto general, al terminar se le puede volver a ofrecer el pago.

**Aceptación.** Poder asociar el gasto al encargo desde la confirmación o vincular un movimiento existente al terminar. Si cambia el importe real, mostrar la diferencia y pedir resolución. Conservar una sola salida y resultado $6,85 en ambas rutas. Probar cancelación, abono parcial y cambio de mes. Nunca conciliar solo por coincidencia de importe ni reescribir cierres anteriores.

### G2 · Alta · La ganancia de una porción depende de vender o aprovechar el resto

**Teléfono.** En Ventas → Tomar pedido → torta de vainilla con chocolate → porción, una unidad a $2,75 destaca $1,47 de ganancia estimada. El texto explica que ello exige aprovechar otras once porciones. Hacer la tanda y empacar una cuesta $13,14. Si el resto se pierde, se pierden $10,39. Ambos cálculos son correctos. La jerarquía visual favorece el escenario optimista.

**Aceptación.** En `Result.tsx` y `QuotePreview.tsx`, cuando sobran piezas, mostrar juntos «Si solo vendes esta porción» y «Si aprovechas el resto» antes de recomendar precio. Si existe lote listo, señalar cómo venderlo desde inventario. La persona debe poder explicar el riesgo sin abrir el desglose.

### G3 · Alta · La misma torta pasa de costo calculado a costo manual

**Teléfono.** Con ingredientes por $49,46 y preparaciones por $0, «Vender ahora» pidió el costo sin empaque de la torta de $28. El pedido ya había calculado $12,94 antes de los $1,20 de empaque. Copiar $14,14 haría sumar el empaque otra vez. La distinción entre tener ingredientes y tener una torta lista es válida.

**Aceptación.** En `CounterSaleSheet.tsx` ofrecer «Usar estimación de mi receta» editable cuando la presentación y el rendimiento permitan calcularla. Mostrar la procedencia de los $12,94, sumar el empaque una vez y mantener visible el efecto en existencias. Si se preparará ahora, abrir la producción con la receta elegida. Verificar producto sin receta, lote parcial y venta desde lote listo.

### G4 · Media · El panel parece contradecir a Caja

**Teléfono.** «Cobros hasta hoy $0» abre «Por cobrar hasta hoy $0». Caja muestra $58 cobrados. En `BusinessHome.tsx` la cifra usa la deuda exigible de `dailyBrief.ts`. La suma cuadra.

**Aceptación.** Usar «Por cobrar hasta hoy» en ambos sitios. Con la demostración, distinguir a primera vista los $0 pendientes, los $58 cobrados, los $63 de entradas y los $42,20 de saldo. Conservar el acceso a los pedidos pendientes.

### G5 · Media · Una compra manual atrasada termina en el día de registro

**Teléfono y lectura.** En `InventoryPanel.tsx` se puede elegir caducidad y, en crédito, vencimiento. Falta fecha de compra. En `backend/src/businesses/cash.ts` se utiliza la fecha del evento si falta la de compra. La importación de factura sí permite fecha de compra. Registrar el lunes una compra del domingo puede mover la salida a otra semana.

**Aceptación.** Ofrecer «Compré hoy» editable con validaciones de período cerrado y fecha futura equivalentes a las de factura. Distinguir compra, vencimiento y día del abono. Probar domingo a lunes y fin de mes.

### G6 · Media · Una cotización anterior puede parecer perdida

**Lógica y lectura.** Simulé 51 cotizaciones con las 50 recientes ya utilizadas. `unusedQuotes` devuelve cero sobre la primera página y una sobre el conjunto. `OrderStart.tsx` oculta la pestaña cuando no hay ninguna disponible en memoria. La ruta Más → Cotizaciones sí permite cargar anteriores. El presupuesto sigue guardado.

**Aceptación.** Mantener «Cotizaciones» accesible si hay más páginas. Buscar por cliente o producto hasta localizar el presupuesto y convertirlo una sola vez sin modificar precio ni exigir rehacerlo.

### G7 · Media · Cambiar la hora de recogida de una torta lista

**Lectura.** `OrderSheet.tsx` ofrece «Reprogramar» al pedido individual confirmado. `OrdersService.move` también limita el cambio a ese estado. Una vez iniciada la preparación, un retraso del cliente no se puede reflejar con ese flujo.

**Aceptación.** Separar la nueva hora acordada de recogida de las horas reales de producción. Conservar consumos, anticipos, estado y fecha original en el historial. Una torta lista que se recoge mañana debe aparecer en la agenda de mañana.

### G8 · Media · Una corrección de método se presenta como devolución

**Lógica y lectura.** Simulé $20 en efectivo registrados por error, ajuste de −$20 en efectivo y nuevo cobro de $20 por transferencia. `paymentHistory.ts` muestra $40 en cobros y −$20 en devoluciones. El neto de $20 es correcto. El cliente no recibió una devolución real. La interfaz permite corregir y reembolsar, pero el agrupamiento de Caja clasifica por signo.

**Aceptación.** Mostrar por separado el ajuste, el cobro corregido y un reembolso real. Mantener la trazabilidad de los tres asientos y distinguir el bruto del cobro efectivo. No inferir el motivo de movimientos anteriores sin evidencia.

## Qué descarté

Una simulación con dos órdenes pendientes para la misma presentación produjo una compra de más en la previsión. El servidor rechaza la segunda orden mediante `pendingPackages` en `inventory.service.ts`. No lo considero un defecto reproducible con el flujo normal. Con proveedores diferentes se mantienen existencias separadas hasta que se autoriza una sustitución.

## Orden de trabajo y validación

1. **Integridad del cierre.** Resolver G1 con una prueba permanente que falle antes del cambio. Verificar G8 en el mismo recorrido de correcciones.
2. **Decisión de venta.** Resolver G2 y G3 juntos. Probar la misma receta entera, por porción, con sobrantes y sin lote. Hacer el cambio de texto G4 en paralelo.
3. **Excepciones habituales.** Resolver G5, G6 y G7. Validar con compras atrasadas, historial largo y entrega aplazada.
4. **Prueba sin ayuda.** En un negocio desechable, pedir a una persona nueva que registre harina que ya tenía, compre otra bolsa a crédito, arme una torta, cotice una porción, cobre un anticipo, pague un adorno, reprograme la recogida y cierre el mes de prueba. Anotar retrocesos, solicitudes de ayuda, errores de importe y si puede explicar saldo, deuda y ganancia. Repetir con una venta de mostrador. No dar por validada la facilidad de uso hasta observar esa sesión.

### Repetir la base de pruebas

En móvil, ejecutar `npm test` y `npm run typecheck`. En servidor, ejecutar `npm test -- --runInBand businesses`. Con `TEST_DATABASE_URL` apuntando únicamente a una base de pruebas local migrada, ejecutar desde backend `npm run test:e2e -- --runInBand 'business(es|-audit|-orders|-inventory|-invoice)-db'`. Revisar que las cinco suites se ejecuten, ya que sin esa variable se omiten. Los ensayos exploratorios de G1, G6 y G8 se describen arriba y no forman parte de la batería permanente.
