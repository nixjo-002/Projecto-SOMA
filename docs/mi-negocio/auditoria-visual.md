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

## Siguientes prioridades de diseño

Revisión de capturas anteriores y código. Estas propuestas siguen pendientes de probar con los componentes actuales.

| Prioridad | Pantalla | Dificultad observada | Cambio a probar |
|---|---|---|---|
| Alta | [Pedidos](ux-pedidos.png) | La fecha, el estado y el saldo se repiten entre líneas de texto. | Agrupar por día, destacar la hora y mostrar la acción de cada pedido según su estado. Mantener separados el cobro y la entrega. |
| Alta | [Cotizaciones](ux-cotizaciones.png) | Una alerta y varios botones por cotización compiten con el producto. | Mostrar precio y ganancia juntos. En pérdidas, facilitar primero la corrección del precio. |
| Alta | [Resultados](resultados.png) y [Taller](taller-mes.png) | El resultado, los cobros y los costos se leen en bloques parecidos. | Separar ganancia y efectivo. Marcar costos faltantes antes de interpretar una cifra. |
| Media | [Recetas](ux-recetas.png) y [Productos](productos.png) | Varias presentaciones se distinguen principalmente por el nombre. | Mostrar la relación entre receta, rendimiento y presentación. Probar nombres largos y fotos ausentes. |
| Media | [Métricas web](metricas.png) | Se comparan varias cantidades sin mostrar en qué paso se pierden visitas. | Agrupar visitas, carritos y solicitudes del mismo período, con el denominador visible. |
| Conservar | [Inicio](panel-diario.png) y [Mostrador](venta-carrito.png) | El inicio ya prioriza el trabajo del día y el carrito mantiene visible el importe. | Usarlos como referencia de jerarquía. Comprobar legibilidad con texto ampliado. |

## Alcance

Se compararon doce capturas de referencia. Se renderizaron los tres paneles modificados con React Native Web y datos simulados en Chrome a 360 píxeles de ancho. También se comprobó Inventario y la apertura del abono a 320 píxeles. Los ejemplos aíslan el contenido del panel, sin la navegación completa. No se enviaron pagos. Quedan pendientes pruebas en Android físico con TalkBack, texto ampliado y mediciones de fluidez.
