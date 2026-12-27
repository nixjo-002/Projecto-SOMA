# Panel diario de Mi negocio

[Vista simulada a 360 píxeles con una panadería de ejemplo](panel-diario.png)

- **Entregas hoy** abre los pedidos pendientes de la fecha actual. Una venta con varios productos cuenta como una entrega. Los pendientes de días anteriores aparecen por separado.
- **Cobros hasta hoy** abre los saldos vencidos o previstos para hoy, descontando los anticipos. Se respeta la fecha acordada. Si no hay fecha de pago se toma la de entrega, y un saldo ya entregado sin fecha se incluye hoy.
- **Preparar pedidos** abre el taller cuando hay trabajos por comenzar o terminar. Vender, tomar pedidos y registrar compras se muestran según el avance del negocio. Los demás apartados siguen en Más.
- El aviso de caducidad reúne lotes vencidos y los que vencen hoy o mañana. Revisarlos no descuenta existencias.
- Si hay faltantes para hoy o mañana, el panel dirige a las compras de la fecha correspondiente o a la orden pendiente del proveedor. Las compras no recibidas todavía no se suman al inventario.
- La estimación de tandas se refiere a la próxima preparación directa de hoy o mañana. Usa las ofertas de la receta y los lotes vigentes en la fecha de preparación. Considera la merma y el redondeo de piezas enteras. No reserva materiales, no resta otros pedidos ni estima recetas con subrecetas.

## Vender en mostrador

[Selección de productos](venta-carrito.png) · [Confirmación del cobro](venta-carrito-confirmacion.png)

Las capturas simulan una panadería en una pantalla de 360 píxeles. Para repetir el ejemplo, parte de tres panes preparados a $0,50 cada uno. Ofrece el pan suelto a $2 y la caja de dos a $3, con $0,20 de empaque por caja. Vincula las dos presentaciones a la misma receta.

1. En **Vender ahora**, toca un pan y una caja. Ambos se quedan sin unidades disponibles. Para cambiar el precio de esta venta, abre **Ver carrito** y toca **Editar** en el producto.
2. Elige efectivo o transferencia y pulsa **Revisar venta**. Comprueba el cobro de $5, el costo de $1,70 con empaque y la ganancia de $3,30. En este paso aún puedes corregir la venta.
3. Pulsa **Registrar venta** cuando hayas entregado todo y recibido el pago completo. El historial agrupa los dos productos. La caja suma $5 y el inventario descuenta tres panes, sin volver a consumir harina.

Puedes combinar hasta 30 productos distintos sin contratar la página web. Si preparaste un producto fuera de SOMA y no tienes porciones de esa receta en inventario, indica el costo unitario sin empaque. Para entregar o cobrar más adelante, toma un pedido.

## Preparar sin pedido

En **Inventario → Preparar para vender**, elige una receta y escribe cuántas veces la preparaste. SOMA propone el rendimiento de las tandas completas. Corrige el total con las porciones que realmente obtuviste.

[Ejemplo con dos tandas](tanda-inventario.png) · [Revisión del costo](tanda-costo.png)

En este ejemplo simulado, una tanda de cuatro panes lleva 500 g de harina. Dos tandas usan 1 kg, aunque al final queden siete panes. Si la harina costó $4,20 y la receta tiene el trabajo y otros costos en cero, cada pan cuesta $0,60 antes del empaque.

- **Revisar ingredientes y costo** permite comprobar los faltantes antes de cocinar. La revisión no reserva ingredientes.
- **Guardar en inventario** pide confirmación. Registra una tanda terminada cuando coincidan los ingredientes, los tiempos y los gastos de la receta con lo que preparaste. Se usan primero los lotes vigentes de vencimiento más cercano.
- Si la receta incluye otras preparaciones, se calculan desde sus ingredientes. Sus porciones sobrantes quedan en lotes separados con su parte del costo. La fecha opcional de caducidad se aplica a todos los lotes de esa operación.
- Una vez guardada la tanda, puedes vender una presentación disponible o crear un producto con la receta seleccionada. El empaque se suma al vender. El historial del inventario muestra la producción aunque todavía no hayas vendido nada.
