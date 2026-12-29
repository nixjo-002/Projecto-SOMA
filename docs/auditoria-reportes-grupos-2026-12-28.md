# Reportes de grupos en SOMA móvil

Revisión local del 28 de diciembre de 2026. El recorrido parte de un grupo del ciclo 2027 abierto en diciembre de 2026. Se hicieron consultas de lectura. Las pruebas de interacción usan datos ficticios.

## Decisión de diseño

La consulta más frecuente debe poder responder cuánto había al empezar el mes, cuánto entró, cuánto salió y cuánto quedó. Antes, el cierre anual aparecía primero y el selector de mes quedaba fuera de la pantalla inicial. El nuevo orden permite acceder a Resumen, Movimientos y Año directamente. Resultados y conciliación conserva su acceso nativo y solo pide datos al abrirlo.

## Auditoría por tarea

| Tarea | Qué se revisó y qué cambia |
| --- | --- |
| Resumen | El mes se elige arriba. La tarjeta de saldo presenta apertura, entradas, salidas y saldo final con la misma fuente que Movimientos. Los préstamos ocupan una fila y respetan los módulos habilitados y los datos históricos. |
| Cobros por concepto | Se redujeron las tarjetas repetidas a filas con importes y previsión. Se distinguen comprobantes y ahorro previo. Los cobros se agrupan por fecha de ingreso. Un anticipo recibido en diciembre puede cubrir enero sin generar una segunda entrada en enero. Para ver a qué cargos se aplicó se usa Caja → Historial de pagos. |
| Detalle y ajustes | La carga del formulario se pospone hasta abrirlo. Permite revisar movimientos agrupados o individuales, registrar entradas y salidas, y gestionar recuperaciones. Se mantiene la confirmación para eliminar. Falta probar con un egreso real recuperado en varios pagos. |
| Movimientos | Estado de cuenta con saldo por día, gráfica cuando hay datos, búsqueda, filtros y detalle por operación. El desglose reserva una fila por concepto para mantener juntos los centavos. El cambio de mes reutiliza el registro anual. Se conserva el límite de filas antes de expandir. |
| Año | Se separan los importes del ciclo y los del mes. El total anual excluye capital de préstamos y gestión. Ahora se explica la exclusión también en móvil. Se conserva la gestión en su propia fila informativa. |
| Simulación de intereses | Acción explícita en intereses. El ajuste modifica la proyección y no el efectivo. Se mantienen las reglas del reparto y el umbral aprobado. |
| Cierre | Se entra por Año. Se revisó el acceso a interés, premios cuando corresponden, recibos por socio, aprobación y entregas. Se mantienen las restricciones del ciclo y las confirmaciones. No se congeló el reparto ni se enviaron mensajes. |
| Entregas | Se revisaron los formularios de recibo, comprobante, débito, transferencia y reversión. Atrás debe cerrar el nivel activo y respetar el guardado. Queda pendiente una prueba completa con datos de un ciclo listo para cerrar. |
| Resultados y conciliación | La pantalla nativa permite comparar caja con cuentas, verificar la gestión y ver diferencias entre comprobantes y asignaciones. Financiación desglosa operaciones y participación. Resumen presenta el ciclo. Se mantiene separada la conciliación del capital y el estado mensual de movimientos. |
| Errores y navegación | Un fallo al obtener el saldo muestra un reintento. Se cancelan peticiones obsoletas y se evita mostrar las cifras de otro periodo. Los formularios usan la navegación nativa cuando la APK confirma el control de Atrás. En versiones anteriores queda el cierre web. |

## Rendimiento y límites de la medición

Se cuentan las peticiones del componente de resumen a métricas y estado de cuenta, sin incluir autenticación, recursos, datos del grupo ni consultas iniciadas al abrir otros formularios.

| Consulta inicial | Antes, según código | Ahora, según pruebas |
| --- | ---: | ---: |
| Enero | 2 | 2 |
| Diciembre | 13 | 2 |
| Cambio de diciembre a noviembre en Movimientos | 11 | 0 |

La primera entrada directa por Reportes también evita descargar la lista de cargos individuales. Se solicita al salir hacia una pantalla que la necesita. El estado anual ya devuelve saldos en centavos desde el servidor. Se eliminó el cálculo paralelo que pedía las métricas de cada mes anterior y suponía un arrastre de cero si una consulta fallaba.

Los conteos no miden segundos ni garantizan el mismo ahorro de tiempo en todas las redes. El estado anual todavía incluye todas las operaciones del ciclo. Para grupos con mucho historial conviene medir tamaño de respuesta, tiempo de procesamiento y desplazamiento antes de decidir si hace falta paginación.

## Verificación

En el Redmi se revisaron la pantalla original y una primera versión de Resumen, Movimientos, Año y la apertura del cierre en borrador. Se probaron las vistas a 320 píxeles con datos ficticios. Las pruebas de regresión están en GeneralSummaryTab.test.tsx, ReportsTab.test.tsx y groupTabNavigation.test.ts. Cubren las consultas, cambio de periodo, reintento, acceso al cierre con y sin préstamos y carga diferida de cargos. No se registraron operaciones financieras ni se modificó producción.
