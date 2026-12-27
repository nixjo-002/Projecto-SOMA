# Auditoría visual de Mi negocio

27 de diciembre de 2026 · Pruebas locales

En el inventario de ejemplo había tres lotes y ninguno cabía en la primera pantalla de 360 × 740. Las instrucciones y las acciones ocupaban todo el espacio. En Proveedores, una empresa sin deudas aparecía antes que una cuenta vencida. La revisión de una tanda obligaba a leer hasta el final para saber cuánto había costado cada pan.

## Cambios comprobados

| Panel | Antes | Ahora | Qué comprobar |
|---|---|---|---|
| Inventario | [Captura](auditoria-inventario-antes.png) | [Captura](auditoria-inventario.png) | El primer lote aparece en la vista de ejemplo. Los $25,95 disponibles se dividen en $21,15 de ingredientes y $4,80 de preparaciones. El aviso abre las fechas de los lotes afectados. |
| Proveedores | [Captura](auditoria-proveedores-antes.png) | [Captura](auditoria-proveedores.png) | Los $22,70 pendientes incluyen $7,40 vencidos y $15,30 en plazo. El proveedor con la fecha más antigua aparece primero. Al tocar su nombre se abre la ficha. Abonar abre la cuenta concreta. |
| Preparación | [Captura](tanda-costo.png) | [Captura](auditoria-tanda.png) | Se ven el producto, siete porciones y $0,60 por porción antes del desglose de $4,20. Las etiquetas conservan los importes de trabajo y otros costos aunque sean cero. |

Los resúmenes usan el color elegido para el negocio. Las barras representan partes de un importe, con etiquetas y valores para poder leerlas sin distinguir los colores. En inventario, el conteo inicial queda visible si se empieza de cero. Con existencias se encuentra en **Más opciones de inventario**. El filtro semanal del inventario incluye hoy y los seis días siguientes, además de los vencidos. El acceso del panel diario sigue enfocado en vencidos, hoy y mañana.

## Pedidos, saldos y cotizaciones

- [Pedidos](auditoria-pedidos.png) destaca la hora dentro de cada fecha, el estado de preparación y el saldo. Toca el pedido para ver los detalles. Cuando una venta agrupa productos, se abre el conjunto.
- [Saldos](auditoria-saldos.png) distingue lo que falta cobrar por pedidos entregados y en curso. En el ejemplo se deben $24. El pago de Mateo vencía el 26 y la entrega está prevista para el 27.
- [Cotizaciones](auditoria-cotizaciones.png) compara venta y costo en la misma escala dentro de cada cotización. En el ejemplo, vender 12 panes a $1,50 suma $18 y cuesta $21,10. La pérdida prevista es $3,10.
- [Probar el precio mínimo](auditoria-precio-minimo.png) abre una nueva cotización con la cantidad y la meta anteriores. El mínimo de $1,76 se calcula con los costos guardados. Multiplicado por 12 da $21,12. Hay que revisar la estimación actual antes de guardar. La opción aparece solo para pérdidas en cotizaciones sin pedido ni solicitud web, con la misma versión vigente del producto y dentro del límite de precio.

## Resultados y Caja

En [Resultados](auditoria-resultados.png), las entregas del mes suman $182. La producción cuesta $105 y hay $3 de bajas. La ganancia es $74. En cambio, los cobros suman $192 y los pagos $74, así que el dinero en caja aumenta $118. Los movimientos de efectivo pueden corresponder a ventas de otras fechas.

- **Cómo se calculó el resultado** muestra los importes por concepto. El [ejemplo sin costos completos](auditoria-resultado-parcial.png) muestra las ventas y explica por qué todavía no se puede calcular la ganancia.
- En [Caja](auditoria-caja.png) hay $118 registrados. Una vez cubiertos los $19 pendientes quedarían $99. La estimación incluye todas las cuentas pendientes y las compras previstas para siete días. Excluye cobros que aún no se han recibido.
- En el [gráfico de siete días](auditoria-caja-semana.png), toca una fecha o usa las flechas. El día 23 empieza con $20, entran $55 y salen $8. Termina con $67. El día 24 conserva ese saldo sin registrar movimientos.
- El aviso de pagos abre **Cuentas**. En el [ejemplo con saldo insuficiente](auditoria-caja-faltante.png), una deuda de $154 deja un faltante de $36. Consultar el aviso no registra un abono.

## Recetas, Productos y Taller

- En [Recetas](auditoria-recetas.png) una tanda de pan rinde 12 porciones y requiere 25 minutos de trabajo y 45 de espera. La barra muestra esos tiempos de la receta principal. Abre **Productos vinculados** para cotizar una pieza o una caja de seis. La lista reúne las presentaciones vigentes que usan esa versión exacta de la receta.
- En [Productos](auditoria-productos.png) se muestran el precio, las porciones, el empaque con costo y la versión de la receta. Si falta el vínculo, la acción principal permite crearlo. Las fichas usan miniaturas o ilustraciones. Al tocar una foto se solicita la imagen completa.
- En [Resultados → Taller](auditoria-taller.png) la previsión de compras de los pedidos confirmados se mantiene arriba al cambiar de mes. El historial muestra las bajas, cancelaciones y porciones guardadas o descartadas al cerrar los pedidos del período.

Se probaron las acciones de cotizar desde una receta y vincular un producto sin receta. A 320 píxeles se comprobó el ajuste de nombres largos, el cambio de mes con insumos pendientes y la apertura de una foto de prueba con respuestas locales simuladas.

## Siguientes prioridades de diseño

Revisión de capturas anteriores y código. Estas propuestas siguen pendientes de probar con los componentes actuales.

| Prioridad | Pantalla | Dificultad observada | Cambio a probar |
|---|---|---|---|
| Media | [Métricas web](metricas.png) | Se comparan varias cantidades sin mostrar en qué paso se pierden visitas. | Agrupar visitas, carritos y solicitudes del mismo período, con el denominador visible. |
| Conservar | [Inicio](panel-diario.png) y [Mostrador](venta-carrito.png) | El inicio ya prioriza el trabajo del día y el carrito mantiene visible el importe. | Usarlos como referencia de jerarquía. Comprobar legibilidad con texto ampliado. |

## Alcance

Se compararon doce capturas de referencia. Se renderizaron los paneles modificados con React Native Web y datos simulados en Chrome a 360 píxeles de ancho. También se comprobó Inventario y la apertura del abono y del editor de precios, la semana de Caja y los casos de datos incompletos a 320 píxeles. Los ejemplos aíslan el contenido del panel, sin la navegación completa. No se enviaron pagos. Quedan pendientes pruebas en Android físico con TalkBack, texto ampliado y mediciones de fluidez.

## Presencia digital

- [Mi página](auditoria-web.png) reúne los cuatro pasos de configuración. El estado de activación y los cambios pendientes son independientes. Cerrar un paso conserva los cambios en la sesión. Salir del panel puede descartarlos.
- [Diseño y portada](auditoria-web-diseno.png) muestra ejemplos de plantilla. La vista previa privada permite comprobar el borrador. Las fichas de muestra requieren selección explícita antes de activar.
- [Revisión de Dulce Canela](auditoria-web-revision.png) muestra el precio web de $1,75 para un pan con precio habitual de $1,50 y el precio original del brownie. Se llegó al diálogo de confirmación sin activar la tienda.
- En el simulador de 320 píxeles se probó el acceso directo a revisión sin productos y con un WhatsApp incompleto. Se corrigió el número y se volvió a la revisión con la selección intacta.

Capturas con React Native Web y datos simulados. Pendiente comprobar la vista previa nativa, la galería y el teclado en un Android físico.

### Editor visual del borrador

Con productos elegidos, «Editar sobre mi página» abre el [editor visual](auditoria-web-visual.png). Desde un paso de configuración se puede entrar por «Vista previa privada» y seleccionar «Editar». Tocar la marca, los textos de presentación, la portada o una ficha abre el editor correspondiente. «Ver como cliente» permite probar el carrito. El guardado sigue pasando por la revisión y la confirmación.

- En Chrome se comprobó el destino de los cuatro accesos sobre las ocho plantillas del borrador local a 320 y 1280 píxeles. Se utilizó la tienda compilada con datos de prueba y se simularon los mensajes del teléfono.
- En la [ficha móvil](auditoria-web-ficha.png) renderizada con React Native Web se rechazó un precio de tres decimales y se aplicó $1,75 al borrador. La revisión mostró ese precio y conservó los $2,50 del segundo producto.
- Pendiente en Android físico comprobar el paso entre la vista web, el editor y la biblioteca, la vuelta con el teclado abierto y la selección de fotos desde la galería.

### Alineación del editor

- En el [borrador de la tienda](auditoria-web-visual.png), los lápices comparten un eje a la derecha. Se puede tocar toda la zona de marca, texto o portada. El acceso al catálogo mantiene su propia acción.
- La [ficha a 320 píxeles](auditoria-web-ficha-320.png) agrupa la foto, el precio y la descripción. Se comprobó al escribir que el precio respeta el ancho disponible y que el foco se identifica con el subrayado verde. El resumen conservó el precio editado de $1,75.
- Los [textos de portada](auditoria-web-textos.png) siguen el mismo alineado. Los campos de varias líneas muestran el espacio usado. Comprobación en Chrome con React Native Web y datos simulados.

### Personalizar la página y elegir imágenes

- [Plantillas](auditoria-web-diseno.png). Se muestran dos opciones completas por página. Se recorrieron las cuatro páginas a 320 píxeles, se eligió Tinta y se comprobó que al volver desde Marca se conservaban la selección y la cuarta página.
- [Color y tipografía](auditoria-web-estilo.png). Cada opción muestra su color o estilo de letra. La selección se distingue por una marca o el fondo y se puede consultar en la vista previa.
- [Biblioteca](auditoria-web-biblioteca.png). Se probaron las favoritas, el filtro de logos sin resultados y el regreso a todas las imágenes. La selección para el borrador queda al pie del detalle.
- [Portada](auditoria-web-portada.png). Se asignaron imágenes distintas a móvil y computadora y se comprobó la selección al cambiar de pantalla. [Marca](auditoria-web-logo.png) permite revisar la imagen elegida sobre tres fondos.

Pruebas de interfaz en React Native Web a 320, 360 y 375 píxeles con imágenes de demostración y respuestas simuladas. Falta verificar la galería nativa, los gestos y el salto desde la vista de computadora en Android físico.

### Vista en vivo durante la configuración

- [Plantillas a 320 píxeles](auditoria-en-vivo-320.png). La tienda permanece visible encima del formulario. Atrás y Siguiente comparten el pie de la pantalla.
- [Estilo](auditoria-en-vivo-estilo.png). Se cambió de Miel a Bosque, se eligió Terracota y se seleccionó la tipografía clásica. La vista mostró los cambios sin guardar la página.
- [Computadora](auditoria-en-vivo-pc.png). La configuración de portada y de productos corresponde al dispositivo elegido en la vista en vivo.
- [Nombre y presentación](auditoria-en-vivo-nombre.png). El texto del borrador se actualiza al escribir. El usuario puede plegar la vista y recuperarla después.

Las pruebas usaron React Native Web y el componente web del borrador en un marco local con el intercambio de mensajes simulado. La sesión de dos productos registró una solicitud por miniatura al cambiar el tema, el color y la letra, alternar los dispositivos y editar el nombre. No se publicó la tienda. Queda por comprobar el teclado y el desplazamiento de la WebView en Android físico.

### Asistente de creación e identidad

- [Selección inicial a 375 píxeles](auditoria-asistente-inicio.png). La biblioteca de prueba usa una foto de cruasán como logotipo. Se muestran los precios de los dos productos sugeridos.
- [Propuesta para panadería](auditoria-asistente-estilo.png). El nombre de los productos condujo a Miel. El análisis de la imagen en la vista previa devolvió tres tonos. Se aplicó inicialmente el color `#b34e0a`.
- [Computadora a 320 píxeles](auditoria-asistente-pc.png). Al elegir Lino y cambiar de dispositivo se mantuvo el tono elegido. Solo se solicitó una miniatura por producto en esa sesión.

Al cerrar la propuesta se recuperó la página inicial sin selección. En una segunda prueba sin logo se desmarcó el pan y se aplicó Lino. La revisión mostró únicamente el brownie a $2,50 y la activación quedó pendiente. Se usaron React Native Web, el borrador web local y datos simulados. Falta comprobar en Android físico la biblioteca sobre el asistente y los mensajes de la WebView.

### Portada, destacados y presentación automática

- [Portada sugerida](auditoria-asistente-portada.png). En la prueba con dos fotos, la comparación de miniaturas de 64 × 64 eligió el brownie. La puntuación estima el detalle central, la exposición y las proporciones. No comprueba si el producto se reconoce o si el recorte es ideal.
- [Textos editables](auditoria-asistente-textos.png). Al elegir el pan como portada, la presentación sugerida pasó a mencionarlo primero. Se conservaron el precio y la selección. Las ediciones manuales tienen prioridad.
- [Destacados](auditoria-asistente-destacados.png). Con cuatro fotos se mostró el brownie en portada y otros tres productos en la sección. Se probó desactivar y reactivar la selección. La sesión solicitó una miniatura por producto. La propuesta necesita al menos dos fotos elegibles aparte de la portada para crear el bloque.

Se probó el flujo local con React Native Web, datos de panadería simulados y el componente web de la vista previa a 320 y 375 píxeles. Se llegó a la revisión sin activar la página. Queda pendiente validar en Android físico.

### Compra desde el catálogo público

Probamos el componente de la tienda con siete productos y una API simulada en Chrome local. Las capturas usan fotos de demostración y una adaptación de Next Image para el navegador de prueba. No se crearon pedidos ni se enviaron datos al negocio.

1. [Ficha y cantidad](auditoria-compra-ficha.png). Desde la ficha se pidieron dos brownies de $2,50. El botón mostró $5,00. La portada y los destacados abren la ficha directamente.
2. [Carrito a 320 píxeles](auditoria-compra-carrito.png). La cantidad se puede cambiar con los botones o el teclado. Las indicaciones de cada producto se despliegan solo cuando se necesitan.
3. [Descuento en Ébano](auditoria-compra-descuento.png). Un pan de $1,50 más un brownie de $2,50 con 10 % de descuento solo en el brownie dieron $4,00 de subtotal, $0,25 de descuento y $3,75 de total.
4. [Entrega en móvil](auditoria-compra-entrega.png) y [en escritorio](auditoria-compra-escritorio.png). Al volver a editar el carrito se mantuvieron el nombre, el teléfono y la fecha. Los campos de Ébano siguen el fondo oscuro de la plantilla.
5. [Solicitud recibida](auditoria-compra-recibida.png). Con dos brownies, el navegador envió una línea de dos unidades y un total esperado de 500 centavos. La pantalla muestra la fecha solicitada y el enlace de seguimiento. La entrega sigue pendiente de confirmación.

Las pruebas de componente cubren también los filtros, las variantes, el cupón eliminado, una fecha bloqueada y el reintento con el mismo identificador. Queda por verificar la recepción en la bandeja del negocio contra la API local y el selector de fecha en un teléfono real.

### Pedidos web recibidos por el negocio

Se probó la bandeja de la APK con React Native Web a 320 y 375 píxeles y respuestas simuladas. Los nombres, teléfonos, costos y existencias son datos de prueba.

- [Bandeja](auditoria-pedidos-bandeja.png). Dos solicitudes para hoy ordenadas por entrega. Cuatro brownies y dos panes forman un solo pedido de $13,00. La indicación «Sin nueces» aparece junto a los brownies. Al actualizar se consulta la bandeja sin sustituir el diseño que se está editando.
- [Revisión](auditoria-pedidos-revision.png). Para entregar a las 21:30 se necesitan 50 minutos de preparación. El horario propuesto empieza a las 20:40. Se prevén $3,00 de costo y $10,00 de resultado.
- [Confirmación a 320 píxeles](auditoria-pedidos-confirmacion.png). El aviso de 500 g de harina faltantes permanece visible junto al saldo por cobrar. El cálculo usa copias de los lotes, sus vencimientos y la demanda ya programada. El faltante es adicional a lo que ya hacía falta comprar.
- [Día bloqueado](auditoria-pedidos-bloqueo.png) y [propuesta alternativa](auditoria-pedidos-alternativa.png). SOMA impidió confirmar el día cerrado. Al probar la fecha siguiente, mantuvo la hora solicitada y recordó acordar el cambio con el cliente.
- [Rechazo de un producto](auditoria-pedidos-rechazo.png). Tras aceptar el diálogo de prueba, se retiraron los brownies. Los panes siguieron pendientes por $3,00.

Quedan pendientes la prueba de extremo a extremo contra el servidor local, el marcador telefónico en Android físico y la comprobación del seguimiento desde el enlace del cliente. El contador de nuevas solicitudes se actualiza al pulsar el botón de recarga.
