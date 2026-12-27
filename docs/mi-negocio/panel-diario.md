# Panel diario de Mi negocio

[Vista simulada a 360 píxeles con una panadería de ejemplo](panel-diario.png)

- **Entregas hoy** abre los pedidos pendientes de la fecha actual. Una venta con varios productos cuenta como una entrega. Los pendientes de días anteriores aparecen por separado.
- **Cobros hasta hoy** abre los saldos vencidos o previstos para hoy, descontando los anticipos. Se respeta la fecha acordada. Si no hay fecha de pago se toma la de entrega, y un saldo ya entregado sin fecha se incluye hoy.
- **Preparar pedidos** abre el taller cuando hay trabajos por comenzar o terminar. Vender, tomar pedidos y registrar compras se muestran según el avance del negocio. Los demás apartados siguen en Más.
- El aviso de caducidad reúne lotes vencidos y los que vencen hoy o mañana. Revisarlos no descuenta existencias.
- Si hay faltantes para hoy o mañana, el panel dirige a las compras de la fecha correspondiente o a la orden pendiente del proveedor. Las compras no recibidas todavía no se suman al inventario.
- La estimación de tandas se refiere a la próxima preparación directa de hoy o mañana. Usa las ofertas de la receta y los lotes vigentes en la fecha de preparación. Considera la merma y el redondeo de piezas enteras. No reserva materiales, no resta otros pedidos ni estima recetas con subrecetas.
