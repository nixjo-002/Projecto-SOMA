# Auditoría visual de SOMA para Android

25 de diciembre de 2026 · Desarrollo local · Emulador de 1080 × 2400 · Cuenta de prueba Casa Miel y grupo de demostración

## Recorrido y resultados

| Paso | Vista comprobada en Android | Hallazgo y resultado |
| --- | --- | --- |
| 1 | Selector de cuenta y contraseña | Se redujo la sombra del panel y se unificó el contorno de los campos. El selector permite desplazarse con la letra al 130 %. |
| 2 | Inicio y Mis grupos | El aviso de ausencia de grupos desplazaba el saludo y el acceso al negocio. Ahora aparece únicamente en Mis grupos, con una explicación. |
| 3 | [Finanzas](finanzas.png) y Perfil | La cuenta local no tiene finanzas personales habilitadas. La pantalla explica cómo actualizar el acceso. Se conservan las alertas para otros errores. Se revisó el encabezado de Perfil y sus preferencias. |
| 4 | Resumen, Mi dinero y [Mi cierre](cierre-130.png) | Las tarjetas de datos perdieron la sombra pesada. La explicación de intereses se lee debajo del desglose sin un recuadro amarillo. Se conserva el detalle desplegable. |
| 5 | [Administración](administracion-130.png), Caja y Financiación | Con letra al 130 % se partía la última letra de Financiación. Las pestañas comunes ahora distribuyen el ancho según el texto y admiten otra fila. Se verificó la lista de operaciones. |
| 6 | [Pago ficticio](pago-130.png) | Se escribieron $40 y se comprobó la distribución en pantalla. No se confirmó ninguna transacción. |
| 7 | Mi negocio, Pedidos, Clientes y Cotizaciones | Se revisaron la entrada, los resúmenes de entrega, los saldos y la lista de cotizaciones. Los buscadores comparten contorno, color de foco y contraste del texto de ayuda. |
| 8 | [Catálogo y solicitudes](catalogo.png) | Una venta de dos productos tenía tres botones principales. Queda uno para la venta completa. Cada línea conserva sus acciones. Se abrió Archivar y se canceló con Volver. |
| 9 | Insumos, Recetas, [Productos](productos.png) e Inventario | Se comprobaron ilustraciones, precios por proveedor, tiempos, versiones y lotes. Editar y Cotizar comparten una fila con iconos y etiquetas que identifican el producto para lectores de pantalla. |
| 10 | Caja y Resultados del negocio | Se inspeccionaron el saldo, las acciones de registro, el margen y el campo de gastos adicionales del mes. No se modificaron cálculos. |

## Cobertura pendiente

- **Prioridad alta.** Probar con una cuenta local que tenga acceso a finanzas personales y con un administrador de un grupo con datos. Los buscadores de administración, caja e integrantes y el importe de liquidación de préstamo se revisaron en código. La demostración solo cubre parte de esos recorridos.
- **Prioridad alta.** Recorrer formularios con teclado virtual en pantalla pequeña, TalkBack y nombres largos. La comprobación al 130 % se centró en acceso y grupo de demostración. Se restauró el tamaño de texto original.
- **Prioridad media.** Revisar recuperación de contraseña, códigos, adjuntos, agenda, publicación del catálogo y estados sin conexión. Las diez entradas de Mi negocio se comprobaron en su vista principal, sin completar cada flujo de edición.
- **Rendimiento.** No se añadieron bibliotecas ni recursos gráficos al paquete móvil. Las capturas pertenecen a la documentación. Falta medir tiempos de cuadro y memoria en un teléfono físico de gama baja.

## Validación local

TypeScript, Expo lint, 247 pruebas de Vitest en 51 archivos y exportación de Android con Expo. La exportación comprueba el empaquetado de los recursos y JavaScript. No se generó un instalador firmado.

## Formularios en pantalla compacta · 26 de diciembre

Prueba adicional con Gboard acoplado en Android, 900 × 1680 píxeles a 420 dpi (343 × 640 dp). Se restauró el tamaño original al terminar.

- **Productos.** Al intentar guardar sin nombre desde el final del formulario, el foco volvió al [nombre del producto](nombre-compacto.png). Con un [precio de cero](precio-compacto.png) se mostraron el mínimo, el valor seleccionado y la etiqueta encima del teclado. Se comprobó el paso por porciones y empaque con Siguiente.
- **Insumos.** Se comprobó el [proveedor obligatorio](proveedor-compacto.png). El recorrido con Siguiente pasó de nombre a proveedor, cantidad y precio. Para 500 g a $2.50 la vista previa mostró $5.00 por kg. Se descartaron los borradores.
- **Alcance.** La cotización y el alta del negocio comparten el editor. Falta recorrer esos dos flujos con teclado y TalkBack, además de recetas y pedidos. Durante la automatización con ADB hubo dos recargas del cliente de desarrollo al escribir Sierra. El recorrido se completó con Molino. No se comprobó el comportamiento en una versión de distribución.

La validación posterior pasó TypeScript, lint, 250 pruebas móviles y exportación Android.

## Recetas, pedidos y confirmaciones · 26 de diciembre

Prueba en el emulador Android de 343 × 640 dp con Casa Miel. Se restauraron la resolución, el teclado y la escala de texto al terminar.

- **Nueva receta.** Se validó el nombre vacío y se usó Siguiente para pasar a las porciones. El [primer paso](receta-compacta.png) muestra Continuar sin desplazar la pantalla a escala normal.
- **Ingredientes.** Se compararon [dos ofertas de chocolate](ingredientes-compacto.png), se probó una cantidad vacía y se seleccionaron 200 g con merma cero. El precio por kg queda diferenciado del precio del paquete.
- **Tiempo y costos.** Se avanzó con el teclado desde trabajo activo hasta el valor por hora. Se revisó el [resumen de la tanda](revision-compacta.png) y se descartó el borrador sin crear una receta.
- **Pedido confirmado.** Se abrió el detalle desde Próxima entrega y se revisó el cobro en efectivo de $18 con [texto normal](cobro-compacto.png) y [texto al 140 %](cobro-140.png). Se volvió sin registrar dinero. Se revisó también el detalle con las fechas separadas y las cifras de total y recibido.
- **Cobertura pendiente.** Los diálogos de venta de varios productos, devolución y reprogramación se revisaron en código. Falta probarlos con TalkBack y en un teléfono físico. No se midió el rendimiento de una compilación de distribución.

TypeScript, lint, 251 pruebas móviles y exportación Android con Expo.

## Caja, inventario y resultados · 26 de diciembre

Prueba con Casa Miel en Android local, a escala normal y en pantalla compacta de 343 × 640 dp con texto al 130 %. Se restauraron la escala y el tamaño originales.

- **[Caja y flujo](caja-flujo.png).** El saldo de $1.30, las deudas de $1.00 y las compras previstas de $31.12 dejan un faltante de $30.82 para cubrir las reservas. La proyección incluye además los cobros previstos. Las barras comparan entradas y salidas con el mismo máximo en todos los días.
- **[Inventario](inventario-valor.png).** Los insumos suman $7.42 y las preparaciones $0.70. La barra representa valor monetario. Cada fila conserva el número de lotes. Se probaron lotes repetidos, sin costo e inventario vacío con Vitest.
- **[Ventas del mes](resultados-mes.png).** El margen del 30,5 % se calcula sobre entregas con costo. La distribución visual entre costo y resultado bruto se omite si hay pérdidas. Se ajustaron las etiquetas para [letra ampliada](resultados-130.png).
- **[Simulación](resultado-simulado.png).** Con $10 de gastos adicionales el resultado registrado se mantuvo en $5.82. El simulado pasó a −$4.18 y faltaron $13.71 en ventas para alcanzar la meta de $37.71. Se salió sin guardar movimientos.

Pasaron TypeScript, lint, 253 pruebas móviles y la exportación Android. Quedan sin comprobación visual el cierre mensual guardado y las comparaciones entre varios productos con pérdidas. No se midieron tiempos de cuadro en un dispositivo físico.

## Inicio de Mi negocio · 26 de diciembre

En el [panel de Casa Miel](inicio-negocio.png) se probaron los accesos En curso, Por cobrar, Próxima entrega y Nuevo pedido. Abren Entregas, Saldos, el detalle correspondiente y Cotizaciones, respectivamente. El directorio conserva las secciones habilitadas por la API. Catálogo estaba deshabilitado en esta ejecución.

- **Agenda.** El panel selecciona la entrega abierta más temprana. Mantiene visibles las entregas atrasadas y distingue la hora de inicio de la hora prometida. Las ventas conjuntas abren su detalle completo.
- **[Saldos](inicio-saldos.png).** Los $95.22 pendientes incluyen $16.00 de pedidos entregados y $79.22 de pedidos en curso. Se comprobó la navegación sin crear pedidos ni registrar cobros.
- **[Pantalla compacta](inicio-130.png).** En 343 × 640 dp con texto al 130 % los indicadores se apilan y el directorio pasa a una columna. Se restauraron la escala y la resolución.
- **Cobertura.** Se probaron en código el orden de entregas, los saldos sin entregas abiertas y la agrupación de carritos. No se observó en tiempo real la transición de medianoche ni el vencimiento de una entrega.

## Vencimiento de entregas y cambio de día · 26 de diciembre

Se usó un reloj de prueba temporal limitado al panel de Casa Miel en el emulador Android. La barra del sistema conserva la hora real del dispositivo. Se retiró la simulación antes de exportar la aplicación.

- **[Entrega de las 15:00](entrega-atrasada.png).** Se mantuvo como próxima hasta las 15:00:59. Al comenzar las 15:01 pasó a «Entrega atrasada». Al tocarla se puede revisar el pedido. El aviso no cambia su estado comercial.
- **[Paso de sábado a domingo](entrega-ayer.png).** Sin salir del panel cambiaron la fecha del encabezado y la etiqueta de Hoy a Ayer. Se usó la hora de Ecuador continental.
- **Segundo plano.** Se comprobó la salida y el regreso a la app con hora real. Con temporizadores simulados se probó una pausa de dos días, una reprogramación, el cambio de año y el inicio sin entregas. El temporizador se cancela al salir y se programa de nuevo al regresar.

Las capturas corresponden a datos ficticios. No se modificaron pedidos ni cobros.

## Nuevo pedido · 26 de diciembre

Se recorrieron dos rutas en Android con la base de pruebas de Casa Miel.

1. [Elegir producto](nuevo-pedido.png), calcular y revisar. Para una Caja de seis a $9.00 el costo fue $11.20. Se probó el precio sugerido de $16.00 y se guardó una cotización local. La app abrió [Cliente y entrega](pedido-entrega.png) sin volver al historial.
2. [Retomar una cotización](pedido-cotizaciones.png). Se muestran las cotizaciones sin pedido entre las 50 más recientes. Se recuperó la misma cotización de $16.00 sin crear una copia.
3. [Cruce de producción](pedido-conflicto.png). Para entregar a las 14:30, iniciar a las 13:20 coincidía con otra preparación. Al aceptar el inicio de las 11:50 se conservó la entrega prometida. El [resumen](pedido-confirmacion.png) mostró el fin a las 13:00. Para una hora que requería empezar en el pasado se probó la propuesta de entrega posterior.
4. [Teclado al 130 %](pedido-hora-130.png). En 343 × 640 dp se ingresó 1630 y se avanzó a una pausa de 15 minutos. Se comprobó la [confirmación](pedido-confirmacion-130.png) con inicio a las 15:05 y fin a las 16:15. Se canceló la edición y se restauraron los ajustes del emulador.

Las sugerencias de horario consideran reservas conocidas, duración y pausa. No evalúan horarios de apertura ni disponibilidad del cliente. El servidor valida la reserva al confirmar. La prueba terminó antes de enviar el pedido. Se conservó la cotización local y no se registraron cobros.

Pasaron TypeScript, lint, 262 pruebas móviles y la exportación Android de Expo.

## Taller y cronología de producción · 26 de diciembre

- **[Agenda diaria](taller-agenda.png).** Se agrupan las preparaciones confirmadas o en curso por fecha de inicio. El tiempo mostrado suma la duración programada, incluidas esperas, sin contar la pausa previa a la entrega. Los pedidos listos siguen en Entregas.
- **[Compras y venta conjunta](taller-compras.png).** Se desplegó la compra prevista de $15.92 del 29. Para el 30 se verificaron dos preparaciones de la misma venta, a las 13:08 y 14:50. Se abrió el detalle de la primera y se volvió sin iniciarla.
- **[Aviso de inicio pendiente](taller-pendiente.png).** Se aceleró temporalmente el reloj de la vista. Al pasar el minuto de inicio la preparación pendiente cambió de etiqueta. Se restauró el reloj real antes de exportar. No se modificaron pedidos, existencias ni cobros.
- **[Letra al 130 %](taller-130.png).** Se comprobó el desglose de insumos en un emulador de 343 × 640 dp. Se restauraron la resolución y la escala originales.

TypeScript, lint, 267 pruebas móviles y exportación Android correctos. Se probaron en código los cruces de medianoche, los avisos de atraso y la paginación que conserva los totales del día. No se midió rendimiento en un teléfono físico.

## Acceso, inicio y paneles de SOMA · 26 de diciembre

Revisión en Android con servicios locales, una cuenta de prueba y el grupo ficticio de demostración.

- [Cuentas con letra al 130 %](acceso-cuentas-130.png). Se abreviaron los métodos de entrada y se sustituyeron las tarjetas por filas. Se probó el inicio de sesión con contraseña.
- [Inicio de Casa Miel](inicio-atajos.png). En cuentas con negocio activo y sin grupos propios ni administrados por cuenta de otros se amplía el acceso al negocio. Se abrió cada atajo y se volvió al panel con Atrás. La pantalla reutiliza la consulta del negocio.
- [Actividad](socio-actividad.png). Los avisos distinguen vencimientos y novedades. El punto de lectura se ubica sobre el icono para dejar más espacio al texto.
- [Bandeja de administración](admin-bandeja.png) y [versión al 130 %](admin-bandeja-130.png). Se revisaron los pendientes con y sin importe conocido y se abrió el registro de pago de demostración.
- [Préstamo al 130 %](prestamo-130.png). Se verificaron el límite, el plazo, el interés y la etiqueta del motivo. Se restauró la escala original.
- En la cuenta de prueba se revisaron el perfil, Grupos sin afiliaciones y Finanzas sin activar. Los mensajes de ayuda y error compartidos ahora tienen iconos y texto integrado en el formulario.

Pasaron TypeScript, lint, 268 pruebas móviles y la exportación Android de Expo. No se enviaron códigos ni se registraron pagos. Queda por verificar visualmente la recuperación completa, los movimientos con Finanzas habilitadas y las operaciones con permisos reales de administrador. No se probó TalkBack ni se midió rendimiento en un dispositivo físico.

## Finanzas personales activas · 26 de diciembre

Se habilitó el perfil financiero de Casa Miel en la base local de pruebas. Quedaron dos ingresos y tres gastos ficticios de diciembre para repetir la revisión. Se verificó que ninguno se anuló.

- [Movimientos en efectivo](finanzas-efectivo-130.png) y [detalle del filtro](finanzas-filtro-130.png). Los $48.95 que salieron del efectivo y los $97.20 de gastos entre banco y efectivo tienen rótulos distintos. La lista combinada identifica el medio de cada movimiento.
- [Categorías](finanzas-categorias-130.png). Se seleccionó Servicios por $48.25. Al pasar a noviembre y regresar a diciembre se mantuvo Gastos y se restablecieron todas las categorías.
- [Anulación de ingreso](finanzas-anular-ingreso.png) y [anulación de gasto](finanzas-anular-gasto.png). Se comprobó el sentido del cambio sobre el saldo y se salió sin confirmar.
- [Proyección](finanzas-proyeccion-130.png). El importe reservado en cero se muestra sin signo negativo.
- [Foco de TalkBack](finanzas-talkback.png). Comprobación visual con teclado en el emulador durante la revisión, antes de añadir el rótulo de cuenta. Se recorrieron Registrar, las pestañas y las cuentas. No se evaluó la locución. Se restauraron TalkBack desactivado y fuente al 100 %.

Pasaron TypeScript, lint, 270 pruebas y la exportación Android local. La base de pruebas no contiene grupos para verificar administración con permisos reales.

## Administración de grupo · 26 de diciembre

Se creó Ahorro Las Orquídeas en la base local de pruebas, con ciclo 2026 y cuatro socios ficticios. Casa Miel quedó como administradora del grupo. Ahora su inicio prioriza el grupo y mantiene el acceso compacto a Mi negocio.

- [Caja](gestion-caja.png), [búsqueda](gestion-busqueda.png) y [lista al 130 %](gestion-socios-130.png). Se encontró a María buscando «maria». La lista conserva los apellidos primero y la búsqueda muestra el número de coincidencias.
- [Ficha](gestion-ficha-130.png), [historial](gestion-historial-130.png) y [préstamos](gestion-prestamos-130.png). Se verificaron el nombre largo, la próxima cuota y las secciones vacías.
- [Comprobante sin imagen](gestion-comprobante.png) y [registro manual](gestion-registro.png). Se revisó el reintento de carga y se volvió de la pantalla de descarte sin enviar el motivo.
- [Imagen de prueba](gestion-imagen-130.png) y [ampliación](gestion-zoom-130.png). Se usó el logotipo de SOMA como archivo de prueba en el almacenamiento temporal local. Se comprobó la carga autenticada, el desplazamiento horizontal y el centrado al reducir la imagen.
- [Resultados y conciliación](gestion-conciliacion.png). Se abrió el informe nativo desde Reportes con caja en cero.

La consulta final en PostgreSQL confirmó cuatro cuotas pendientes de $45, $0 pagados y un comprobante sin asignar ni descartar. Se restauró la escala al 100 %. Pasaron TypeScript, lint, 272 pruebas móviles y la exportación Android. No se verificaron pagos confirmados, el envío de avisos ni el rendimiento en hardware físico.

## Sistema de diseño y formularios · 26 de diciembre

La primera etapa abarca acceso, controles nativos compartidos, confirmaciones, Caja, comprobantes y formularios de Mi negocio. Las páginas integradas mediante WebView conservan sus estilos.

### Criterios de implementación

- `mobile/src/brand.ts` define los colores, espaciados, radios, tamaños mínimos y estilos tipográficos. Las pruebas de contraste comparan etiquetas y fondos con una relación mínima de 4,5 a 1 y bordes de campos con 3 a 1.
- `ActionButton` conserva la etiqueta accesible durante la espera. La acción principal ocupa al menos 56 dp de alto y la de texto, 48 dp. Las acciones destructivas de los diálogos mantienen la confirmación explícita.
- `FieldInput` reserva 52 dp de altura mínima. El contorno de foco mantiene las dimensiones del campo. En importes, el signo de dólar queda fuera del valor editable.
- `Field` muestra la validación debajo del campo mediante `InlineNotice`. Al resolver el error vuelve a aparecer la ayuda. Los avisos informativos comparten el mismo estilo sin añadir tarjetas.

### Revisión en el emulador Android

- [Acceso](sistema-acceso.png) y recuperación hasta la solicitud de código, sin enviarlo.
- [Nuevo producto](sistema-producto.png), [selector de ilustraciones](sistema-ilustraciones.png) y [confirmación para descartar](sistema-confirmar.png). Se comprobó la sugerencia automática de brownie y se descartó el borrador.
- Con fuente al 130 % se revisaron [precios de insumos](sistema-insumos-130.png), [validación del nombre](sistema-validacion.png) y [foto recortada](sistema-foto-130.png). Se restauró la escala al 100 %.
- Al cambiar el tamaño de letra durante una sesión, Android perdió el registro del selector de imágenes. Se comprobó la selección después de reiniciar la aplicación. Si vuelve a ocurrir, los formularios de negocio indican cómo recuperarse. El cambio no corrige el fallo nativo de registro.

Pasaron TypeScript, lint, 277 pruebas móviles y la exportación local de Expo para Android. Sin cambios de API, dependencias ni migraciones. No se midió rendimiento en un teléfono físico.

## Navegación de gestión · 26 de diciembre

La cabecera identifica el grupo y la sección. La barra de navegación anuncia la pestaña seleccionada. Pulsar de nuevo la misma ruta conserva la vista montada. Cuando se abre una ficha o un pago, su ruta es distinta y la pestaña permite volver a la lista.

- [Miembros](nav-miembros.png) presenta los permisos bajo un desplegable. El buscador marca el foco y las filas comparten una sola superficie. Se mantienen las señales de suspensión y la sangría de cuentas adicionales.
- [Reportes](nav-reportes.png) muestra el ciclo del grupo y usa el formato de dólares de Caja en el resumen y en el estado de cuenta. Los cambios afectan a la presentación integrada. Se conservaron los cálculos y las acciones del cierre.

Las capturas corresponden al administrador de un grupo de prueba en Android. La N de la esquina pertenece al servidor de desarrollo de Next.js. No se comprobó el rol de administrador general en el emulador ni el rendimiento en un dispositivo físico.

Pasaron TypeScript, lint móvil, 278 pruebas móviles, la exportación Android de Expo y la compilación web. Las 687 pruebas web pasaron con `NODE_OPTIONS=--no-experimental-webstorage` en Node 26. Sin ese ajuste, ocho pruebas de caché fallaron al acceder a `localStorage`. El lint web informó 259 errores y 81 advertencias. Al comparar los archivos editados con su versión previa no se encontraron diagnósticos nuevos.

Se reinició el emulador tras un bloqueo gráfico durante la primera comprobación. En la segunda pasada se abrió una ficha, se volvió a la lista con la flecha y se verificó que la búsqueda seguía escrita al pulsar de nuevo Miembros. Se comprobó el paso de [Configuración](nav-configuracion.png) a [Caja](nav-caja.png) sin modificar reglas ni registrar pagos.

Queda pendiente armonizar la ficha de socio, que conserva el encabezado turquesa y la coma decimal. El contador de Miembros muestra el total del grupo incluso durante una búsqueda.

## Revisión del frontend integrado · 26 de diciembre

El análisis inicial registró 259 errores y 81 advertencias de ESLint. De los errores, 229 eran usos explícitos de `any`. Se definieron tipos para los datos compartidos y se retiraron el formulario de configuración anterior y su selector. Las reglas de ESLint se mantuvieron activas.

- [Búsqueda](ref-busqueda.png) muestra cuántos miembros coinciden con el filtro. [Ficha](ref-ficha.png) usa el verde y el formato de dólares de Caja dentro de la app.
- [Configuración en consulta](ref-modulos.png) muestra el estado del módulo sin ofrecer activación. Se comprobó el cambio de Cuotas a Préstamos y la vuelta en el emulador. Las pruebas de componente también cubren la edición y el guardado explícito con permisos generales.
- Eventos descarta respuestas tardías y permite reintentar consultas fallidas. Los comprobantes sin fecha válida bloquean la eliminación del préstamo y quedan fuera del total mensual hasta que se pueda determinar su mes.

Pasaron 694 pruebas del frontend con `npm test`, TypeScript, la compilación de Next.js y `npm run lint -- --max-warnings=0`. Vitest usa el almacenamiento de jsdom en las versiones de Node que permiten desactivar su implementación nativa. Los mensajes de obsolescencia de Node y de navegación simulada de jsdom siguen apareciendo en la consola de pruebas.

Las capturas se tomaron con el servidor de desarrollo y datos locales. Esta revisión no incluye una nueva compilación de APK ni mediciones en hardware físico.
