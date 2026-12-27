# Confirmaciones en Mi negocio

Revisión local de la aplicación de repostería, 27 de diciembre de 2026.

La fricción aparecía cuando el formulario ya contenía la decisión, pero el siguiente botón abría otra pantalla con los mismos datos. En los recorridos habituales, el botón indica la acción que se va a guardar. Los cálculos previos solo muestran resultados.

## Cambios aplicados

| Recorrido | Qué ve la persona antes de guardar | Cuándo se mantiene una revisión |
| --- | --- | --- |
| Mis costos habituales | Valores para las próximas recetas y resumen del cálculo | Borrar valores o salir perdiendo cambios |
| Pedido manual | Cliente, horario de producción, entrega, importe y aviso de cobro aparte | Reprogramación, solicitud web, fecha cerrada o pérdida prevista |
| Fecha de pago | Fecha elegida e importe previsto, con la acción de guardar o quitar en el mismo pedido | Cambiar la selección del calendario aún permite corregirla antes de guardar |
| Entrega individual pagada | Instrucciones y botón de entrega en el pedido | Entrega con deuda, entrega conjunta o cancelación |
| Vender ahora | El carrito calcula costo y resultado, indica el efecto en inventario y exige pulsar Registrar venta | Venta con pérdida o descarte del carrito |
| Tanda para vender | El resultado del cálculo muestra ingredientes, faltantes, costo y cantidades que se guardarán | Si faltan ingredientes se debe resolver la compra antes de guardar |
| Compra manual | Cantidad recibida, inventario resultante, salida de caja y deuda | Sustitución de insumo o posible confusión con una orden pendiente |
| Factura | La última pantalla reúne proveedor, fecha, lotes, importe y forma de pago | Se mantiene la revisión de líneas, asignaciones y diferencias de IVA antes del pago |
| Proveedores | La orden queda pendiente. Al recibir se muestran las existencias y los paquetes pendientes | Cancelar el resto de la orden |
| Caja | Importe y saldo resultante. Un abono muestra la deuda restante | Saldo negativo, retiro que compromete dinero reservado, posible gasto duplicado o cierre mensual |

## Otros recorridos revisados

- En recetas y cotizaciones, la vista de resultados permite comprobar rendimientos, precio y margen antes de guardar. Se conserva.
- El inicio y el fin de una preparación y los cobros ya tenían una acción final directa. Se conserva la decisión sobre sobrantes.
- El inventario inicial se carga una sola vez por presentación. Las bajas, ajustes y devoluciones también tienen consecuencias sobre existencias o saldos. Se mantienen sus avisos.
- Se mantienen las revisiones de cambios públicos en la tienda y de permisos de otras personas.

## Verificación

Las pruebas automatizadas de Caja cubren abonos, límites, saldos, reservas y posibles duplicados. En una simulación local con controles y servidor sustituidos se ejercitaron las pantallas de venta, gasto, creación y recepción de órdenes. Se comprobó que calcular el costo no guarda una venta, que el doble toque genera un solo envío y que las advertencias de pérdida y caja negativa interrumpen el guardado.

Falta recorrer los cambios completos con controles nativos en el teléfono. Para repetir la comprobación sin afectar pedidos en curso, usar datos de prueba aislados. Revisar una compra a crédito, una factura con varias líneas, una entrega pagada y otra con saldo. Comprobar el historial después de cada operación y verificar que cerrar el formulario antes de guardar no origine movimientos.
