# Mi negocio · Un día en una repostería independiente

Auditoría local del 27 de diciembre de 2026 sobre `c4b32138`. La pregunta central es si alguien que vende desde casa puede saber qué debe entregar, cuánto cobró, qué debe y cuánto ganó sin llevar una segunda libreta.

## Seguimiento de las correcciones locales

El dictamen y las observaciones que siguen a esta sección describen la versión auditada. El recorrido de caja posterior a las correcciones se ejecutó en PostgreSQL local. La vela, la compra de harina y los dos cobros de la torta dejaron $19 en caja, $0 pendientes del cliente y $4 por pagar al proveedor. El pago final dejó $15.

| Caso | Comportamiento actual y criterio de revisión |
|---|---|
| A1 | Al cancelar una preparación, elegir nada, parte o todo. Con cero uso se revierte el retiro y el costo de esa preparación queda en cero. El uso parcial aplica el mismo porcentaje a los ingredientes de todas las preparaciones en curso de la venta. Se devuelven unidades enteras y se conservan los vencimientos. Los productos ya terminados conservan su costo. |
| A2 | Con el inventario apagado se omiten faltantes estimados en caja, compras y proveedores. Las cuentas por pagar siguen vigentes. |
| A3 | El inicio ofrece acceso a Cómo trabajo. Desactivar el alta sin receta permite seguir editando precios de productos manuales existentes. Las ventas anteriores conservan el precio registrado. |
| A4 | La deuda de una nueva compra manual toma la fecha de la compra. Se mantienen las fechas históricas. |
| A5 | Sin seguimiento, el costo de la tanda corresponde al pedido y el exceso queda sin clasificar como desperdicio. También se cubre la pausa entre inicio y cierre. |
| A6 | En modo flexible se puede vender una torta preparada aparte aunque quede una porción suelta. Esa porción permanece disponible. |
| A7 | Se conserva la preferencia de modo estricto para nuevas pausas. Al reactivar hay revisión voluntaria por lote. El recuento actualiza existencias sin crear pagos ni ventas durante la pausa. |
| A8 | Antes de preparar se puede modificar el producto, cantidad, precio y adicionales, con revisión del saldo y la agenda. Cambiar cliente exige que todas las líneas sigan confirmadas. Una línea retirada de una venta sin cobros se conserva cancelada. Una preparación iniciada permite corregir notas. Los anticipos y revisiones quedan registrados. |
| A9 | Hay borradores locales de receta y del formulario de pedido por cotización, protección de reintentos de receta y búsqueda del historial por cliente, teléfono, producto o fecha. Una coincidencia en el segundo producto recupera toda la venta. |

Pasaron 539 pruebas móviles, 51 unitarias de negocios, 66 de integración con PostgreSQL y 148 de pasarela. También pasaron la comprobación de tipos móvil, el análisis estático del código revisado, las compilaciones de servidor y web y la exportación Android. Las migraciones locales son 1798333100000 y 1798333200000.

Con 1.095 pedidos entregados, cuatro mediciones de preparación del panel en servidor local dieron 177, 169, 164 y 166 ms. La respuesta aún incluye el historial y pesó 1.050.219 bytes. La consulta móvil se probó con datos sintéticos. Falta medir apertura y búsqueda en el teléfono, comprobar la interrupción de Android, la sesión vencida, el corte de red y la concurrencia desde dos equipos reales. También siguen pendientes la prueba de cámara con facturas en campo y el recorrido sin asistencia con una persona nueva.

## Dictamen original

El recorrido normal funciona, incluida la separación entre cobro y entrega. La mayor dificultad aparece al cambiar de forma de trabajo a mitad del día. Pausar el inventario oculta controles, pero quedan cálculos que presuponen que el negocio tiene cero ingredientes. Además, iniciar una preparación se interpreta como haber consumido materiales. Una persona que pulsó por error puede terminar con una pérdida en el cierre.

Recomiendo resolver primero A1 y A2, luego A3 a A6. Mantendría las funciones existentes y evitaría añadir confirmaciones generales. Cuando falte un dato, la intervención debe aparecer en el punto donde cambia el resultado.

## Recorrido de principio a fin

| Momento y pregunta de la persona | Qué observé | Qué comprobar antes de darlo por terminado |
|---|---|---|
| 1. Entro por primera vez. ¿Puedo empezar con lo que ya vendo? | En repostería se prioriza la receta. El alta sin receta requiere descubrir Más → Cómo trabajo. Al activarla, el inicio admite la venta directa. | En el alta, ofrecer «Ya sé mi precio» y «Quiero calcularlo». Guardar la elección y ocultar los controles que sobren. |
| 2. Configuro mi forma de trabajar. ¿Puedo cambiar después? | El servidor guarda la preferencia por negocio y protege las escrituras simultáneas. El modo flexible está activo de entrada. El alta sin receta está apagada. | Probar las seis combinaciones de inventario y alta manual. Diferenciar crear, editar y vender productos existentes. Ver A3 y A7. |
| 3. Calculo lo que cuesta mi tiempo, gas, agua y luz. | Hay valores habituales y ayudas por servicio. Una receta compuesta permite separar el ensamblaje de los servicios de las partes. | Mostrar cuándo falta valorar trabajo y cuándo se eligió cero. Al cambiar el costo habitual, indicar qué recetas conservan valores anteriores. |
| 4. Compro harina. ¿Registro precio o compra? | Se puede registrar el precio sin mover dinero, ingresar saldo inicial, comprar o recibir un pedido a proveedor. La receta admite añadir un insumo durante la edición. | Mantener dos verbos claros, «Guardar precio» y «Registrar compra». Comprobar que un precio informativo no genere deuda ni existencia. |
| 5. Recibo una factura. ¿Puedo corregir lo leído? | Hay revisión de líneas, presentación, proveedor, total, IVA y pago. Las pruebas cubren factura repetida y reversión de líneas inválidas. | Repetir con PDF de varias páginas, foto torcida, unidad incorrecta, abreviatura ambigua y total ilegible. La precisión de cámara y OCR en campo sigue pendiente. |
| 6. Pago una parte y quedo debiendo. | Caja separa el pago de la obligación y protege el saldo al abonar. Hay una diferencia de fechas según cómo se registre la compra. | A4. Comparar compra manual y factura del mismo día. Confirmar que un segundo abono no cobre la misma deuda. |
| 7. Preparo una receta conocida. | Hay rendimiento por tanda, tiempo, merma, componentes, escalado y protección al cerrar con cambios. | Probar interrupción real de Android en mitad de una torta con foto. El aviso de descarte no demuestra recuperación tras cerrar el proceso. |
| 8. Armo la torta para vender entera, porción o caja. | Se reutilizan recetas y presentaciones. En el Redmi se distinguían la torta completa y la porción con imágenes, precio y rendimiento. | Evitar expresiones como «1 porción por unidad» si basta «1 galleta». Al cambiar la receta, identificar qué presentación sigue vinculada a la anterior. |
| 9. Cotizo para una persona. ¿Gano dinero? | La cotización distingue hacer una tanda y aprovechar sobrantes. La venta directa puede repartir el costo por todo el rendimiento. | A5. Mantener el mismo supuesto de aprovechamiento visible cuando se compara el precio y cuando se vende. |
| 10. Me escriben por WhatsApp o llega una solicitud web. | Nuevo pedido admite productos y cotizaciones. Se buscan contactos similares en el pedido individual. La solicitud web requiere aceptación y respeta días bloqueados. | Comparar pedido individual con carrito de varios productos. No fusionar por nombre o teléfono compartido. La edición estética de la tienda queda fuera de esta auditoría de gestión. |
| 11. Reservo una fecha, recibo anticipo y el cliente cambia de idea. | Hay validación de solapamientos, adelantos y cambio de recogida individual. El cambio de recogida conserva la preparación. | A8. Ensayar cambio de sabor, cantidad y cliente después del anticipo. La nueva fecha por sí sola no resuelve esos cambios. |
| 12. Empiezo a preparar. ¿Qué se descontó? | Con inventario se consideran lotes, caducidad y sobrantes. Sin inventario se usan costos de receta. Una prueba de cambio de modo simultáneo admitió una sola escritura. | A1. Diferenciar inicio accidental y consumo real, especialmente si el cliente cancela. |
| 13. Termino y entrego. | El cierre permite ajustar rendimiento y costos. Sin existencias se omite la elección de sobrantes. Se puede entregar con saldo pendiente. | A5. Separar porciones desconocidas, guardadas y desechadas. Distinguir lo entregado de lo cobrado. |
| 14. Llega otra persona y quiere comprar ahora. | La venta de mostrador admite carrito, costo por unidad y empaque. Una existencia parcial puede impedir seleccionar la presentación completa. | A6. Ensayar una porción restante y otra torta preparada aparte. No descontar dos veces ni permitir una salida superior al saldo. |
| 15. Corrijo un cobro o hago una devolución. | Se distinguen corrección, devolución y reembolso definitivo. Hay protección contra reintentos y cobros superiores al saldo. Un anticipo debe devolverse antes de cancelar. | Verificar en la pantalla final cuánto vuelve a deber el cliente y cuánto salió de caja. Ensayar efectivo registrado por error como transferencia. |
| 16. Reviso el dinero al final del día. | Hay detalle de movimientos por período, compras pagadas y cuentas por pagar. La previsión puede reservar compras inferidas incluso con el inventario apagado. | A2. Mantener visibles saldo efectivo, deuda real y previsión como conceptos separados. |
| 17. Cierro el mes y vuelvo a abrir la aplicación. | Se conserva el cierre y se protegen compras retroactivas. La cancelación accidental afecta el resultado mensual. | A1 y A4. Conciliar contra una libreta independiente y revisar el mes siguiente sin modificar cierres históricos. |

## Hallazgos reproducidos

### A1 · Alta · Cancelar un inicio accidental deja una pérdida

Preparar una receta de cuatro porciones con 500 g de harina a $3/kg, sin otros costos. Iniciar el pedido sin inventario y cancelarlo inmediatamente, sin haber usado ingredientes. El indicador de costo cancelado sumó $1,50. En una segunda prueba se fechó exclusivamente el pedido temporal en un mes terminado para ejecutar el cierre real. El cierre mostró ingresos $0, egresos $0, saldo $0 y resultado −$1,50.

El valor procede del costo de inicio cuando no hay resultado final. Es razonable si se consumió todo. El sistema no permite distinguir ese caso de un toque accidental. En la cancelación de un pedido iniciado, permitir declarar consumo nulo, parcial o total y mostrar el impacto. Si hubo retiros reales, compensarlos de forma trazable y bajo control de existencias. No restaurar automáticamente lotes usados o caducados.

Referencias en `inventory.service.ts` (start), `orders.service.ts` (status), `insights.ts` (cancelledCost) y `cash.ts` (close) del servidor.

### A2 · Alta · Caja y Proveedores calculan faltantes con el inventario apagado

Simular $5 en caja, sin deudas ni órdenes de proveedor. Para mañana se requieren 500 g de harina y el paquete cuesta $6. Con inventario apagado, Compras no lista faltantes. El cálculo usado por Proveedores devuelve un faltante y la previsión reserva $6, dejando −$1 disponible. El saldo contable sigue en $5. Es una previsión engañosa, no un débito.

La lista de compras consulta la preferencia en `shoppingDays.ts`. Proveedores y la previsión usan `supplyAlerts` en `insights.ts` por otra vía. Cuando el stock es desconocido, no inferir una compra obligatoria. Conservar las órdenes de proveedor reales, las deudas y los pagos. Si se ofrece una estimación opcional, identificarla como tal.

### A3 · Media · Un producto existente pierde la edición de precio

Activar productos sin receta, crear una vela a $1, venderla con costo de $0,35, apagar la creación sin receta e intentar cambiar su precio a $1,25. El servidor exige una receta. El historial sigue ahí. La tarjeta de producto mantiene la acción de editar.

En `businesses.service.ts`, product aplica la misma condición al alta y a la edición. Permitir cambiar precio, nombre y foto de las fichas existentes, preservando las ventas registradas. Seguir ocultando el alta cuando se desactive.

### A4 · Media · Fecha de la deuda distinta de la fecha de compra

Registrar manualmente una compra de $6 del 31/01/2025, pagar $2 y dejar $4 con vencimiento el 10/02/2025. El desembolso figura el 31/01/2025 y la deuda se origina el 27/12/2026, día de registro de la prueba. No se alteró el importe. La obligación aparece creada después de vencer.

La compra manual en `inventory.service.ts` (addLot) omite el día en la cuenta por pagar. La factura en `invoice.ts` sí usa el día de compra. Usar el mismo criterio en ambos caminos, conservando aparte la fecha de registro. No cambiar en bloque las deudas anteriores.

### A5 · Media · Un sobrante sin seguimiento se clasifica como descarte

Vender una de cuatro porciones a $2, con una tanda de $1,50 y sin inventario. La aplicación omite la pregunta de sobrantes, envía cero porciones guardadas y el informe interno contabiliza tres desechadas. Se registra un resultado de $0,50. Con reparto completo, la estimación por porción sería $0,375 antes de redondear y el margen sería distinto. La diferencia responde al aprovechamiento supuesto.

En `finishPreparation.ts`, `production.ts` y `insights.ts`, distinguir «sin seguimiento» de «descarte confirmado». Mostrar el criterio de costo junto al resultado. Evitar inventar merma o añadir otra pantalla obligatoria. La prueba verificó el informe interno, no una pantalla de desperdicios visible.

### A6 · Media · Una porción suelta bloquea vender una torta preparada aparte

Con una porción disponible y un producto que requiere doce, la selección devuelve una porción y cero productos completos. La vista de existencias exige unidades completas. La venta manual exige disponibilidad cero. Al intentar registrar la venta, la validación indica que solo se pueden entregar cero unidades.

Es una limitación de la política de venta actual, no un error de división. En modo flexible, ofrecer «La preparé aparte» sin tocar la porción existente. Mantener la protección contra sobregiros y el comportamiento estricto cuando se elija. Revisar juntos `CounterSaleSheet.tsx`, `counterSale.ts` y `counter-sale.ts`.

## Riesgos observados en la revisión de código

**A7 · Reactivación.** El inventario conserva las cantidades anteriores al pausarlo. Las compras y ventas del período apagado no reconstruyen esos saldos. Al pasar de estricto a apagado y volver a encenderlo en otra sesión, el formulario inicializa la elección por pedido en flexible. Probar que la preferencia anterior se conserve y ofrecer un recuento voluntario con fecha del último control antes de confiar en la cifra.

**A8 · Modificaciones.** La recogida individual y el seguimiento de pagos tienen controles específicos. No encontré un recorrido equivalente para cambiar una línea de un pedido agrupado confirmado conservando el anticipo. Antes de preparar, permitir revisar diferencias de precio, reserva y saldo. Después de iniciar, conservar los consumos y registrar el ajuste. Evitar borrar el historial.

**A9 · Volumen y recuperación.** La agenda carga pedidos y movimientos históricos, mientras las cotizaciones sí usan páginas. Medir apertura y búsqueda con un año de actividad, fotos y equipo de gama baja. Probar corte de red después de guardar, dos teléfonos, proceso terminado por Android y retorno con sesión vencida. No se ha demostrado lentitud ni pérdida de borrador en estos casos.

## Pruebas y límites

- Pasaron las 533 pruebas móviles, 51 unitarias del módulo de negocios, 47 de integración en PostgreSQL local en ocho suites y 146 de la pasarela. También pasaron tipos y lint móviles. Son 777 pruebas existentes, no 777 recorridos humanos.
- Se ejecutaron 11 comprobaciones adicionales temporales. Tres cumplieron la expectativa y ocho mostraron discrepancias frente a los criterios de esta auditoría. Se agrupan en seis hallazgos porque dos pruebas revisan la misma cancelación y dos revisan la misma previsión. Las expectativas de consumo, merma y venta por fuera son decisiones de producto que conviene validar.
- También se comprobó que una compra a un precio nuevo actualizó el costo de la siguiente cotización sin inventario y que dos cambios simultáneos con la misma versión no se aplicaron ambos. Las pruebas usaron cuentas temporales y limpieza por identificador.
- Se inspeccionó Nuevo pedido en el Redmi. Los demás recorridos combinan lectura de interfaz, lógica móvil y servicios con PostgreSQL local. No se efectuó un recorrido táctil completo, una prueba con una persona externa ni una validación en producción.

## Prueba final con una persona que empieza

Usar un negocio vacío y entregar una tarjeta con tres encargos. No explicar botones. Registrar dónde se detiene, qué cree que ocurrió y si puede volver atrás.

1. Vende una vela de $1 sin receta. Cambia su precio para mañana y comprueba que la venta de hoy siga en $1.
2. Compra $6 de harina, paga $2 y deja pendiente $4. Prepara una torta de $20, recibe $5 de anticipo y cambia la recogida. Al entregar cobra $15. Sin otros movimientos y partiendo de cero, el efectivo más transferencias suma $19 contando la vela, el cliente debe $0 y quedan $4 por pagar. Al pagar al proveedor quedan $15.
3. Con el inventario apagado, inicia por error otro pedido y cancélalo antes de usar ingredientes. Identifica si cambió el dinero, el resultado o la deuda. Reactiva el inventario, verifica el saldo físico y explica qué se guardó durante la pausa.

Dar por aprobado el recorrido cuando la persona pueda justificar esos importes, distinguir una previsión de una obligación y corregir el error sin asistencia ni registros duplicados.
