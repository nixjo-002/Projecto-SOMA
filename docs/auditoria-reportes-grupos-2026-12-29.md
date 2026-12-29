# Reportes de grupos · Segunda revisión de la APK

29 de diciembre de 2026 · Código revisado hasta `a07a5ded`

## Decisión propuesta

Conservar **Resumen, Movimientos y Año**. Integrar el acceso a conciliación junto al saldo de Resumen y el análisis de resultados en Año. Dejar un solo formulario para movimientos y una sola definición de cada pendiente. Mantener disponibles las acciones de devolución, simulación y cierre sin obligar a recorrerlas para consultar un saldo.

La prueba de comprensión es que un administrador pueda explicar, sin abrir otro panel, cuánto dinero debería tener hoy, cuánto se aplicó al mes seleccionado y por qué ambas cifras pueden diferir.

## Evidencia y alcance

- Lectura local de los tres grupos de la copia, dos de 2026 y uno de 2027. Se contrastaron las respuestas de los servicios de métricas, estado de cuenta y resultados del administrador. Sin cambios de registros. Los importes de los ejemplos de interfaz son ficticios.
- Chrome local con una ventana interna de 360 × 740, componentes de la vista móvil, CSS compilado y respuestas simuladas. Se recorrieron Resumen, Detalle y ajustes, Movimientos, Ingreso y Año. Sin envíos. En esas pantallas no apareció desbordamiento horizontal general. Esto no cubre teclado, fuente ampliada ni lector de pantalla.
- Revisión de código para la navegación nativa, fondos, simulación y cierre. No se repitió el recorrido en el Redmi en esta revisión. No se ejecutaron pagos, aprobación, anulaciones, entregas, notificaciones ni recuperación de dinero.
- 58 pruebas existentes pasaron. Fueron 29 de interfaz y utilidades web, 24 de servicios y 5 de conciliación móvil. Los defectos visuales reproducidos requieren pruebas nuevas.

## Primero, evitar interpretaciones económicas incorrectas

| Prioridad | Hallazgo y evidencia | Corrección y criterio de aceptación |
| --- | --- | --- |
| Alta | **Se pierde el signo.** Resumen y Movimientos mostraron −$12.00. El mismo saldo se convirtió en «Capital Oficial $12,00» al abrir Ajustes. El formateador aplica valor absoluto. | Usar moneda con signo y la misma denominación del saldo de origen. Probar negativo, cero y positivo. Reservar el valor absoluto para filas que ya expresan explícitamente la dirección. |
| Alta | **Un pendiente saldado sigue mostrando dinero.** Una salida de $15 totalmente devuelta mostró «Total pendiente $15,00» junto a «Pagado». En la copia, 5 de 9 agrupaciones por descripción tienen pendiente cero. | Cuando falta cero, mostrar «Devuelto» y saldo cero. Si interesa, separar el monto original en el detalle. La suma del pendiente por grupo debe coincidir con el pendiente general. |
| Alta | **Un ingreso aparece como deuda.** Una rifa simulada de $20 mostró «Total pendiente −$20,00» y «Pagar». El panel siguiente sí filtra solo salidas. Es un fallo reproducido de presentación y navegación. No se demostró un cobro indebido. En la copia no había entradas manuales para este caso. | Calcular pendientes solo sobre salidas recuperables. No ofrecer cobrar una entrada. Probar ingresos y salidas con el mismo concepto, abono parcial, devolución total y reversión. |
| Alta | **Dos formularios, dos fechas.** Movimientos permite elegir el día y deriva el período de la fecha. Ajustes envía el período consultado junto con la hora actual. El estado de cuenta usa el día 1 si no coinciden y Resultados usa la fecha efectiva. No había discrepancias de mes en los 32 movimientos locales. | Una sola captura de fecha y validación equivalente en el servicio. Mostrar claramente qué día se registrará al consultar un mes pasado o futuro. Validar con diciembre y enero sin reescribir el historial. |
| Alta | **Capital emitido frente a deuda.** En un grupo sin cuotas de capital pendientes, Resumen informó un residual de dos centavos y Resultados informó cero capital pendiente. Se comprobaron diferencias entre capital desembolsado y emitido en cuatro préstamos de la copia. | Separar residual de emisión de deuda exigible. Para un mismo corte, verificar cargos pendientes, pagos, ahorro aplicado y préstamos históricos combinados. No cobrar automáticamente ni ocultar importes pequeños. Un centavo realmente adeudado debe seguir visible. |
| Alta | **Distinto alcance de caja.** El anticipo anterior a enero figura en caja física y cubre cargos del año. El estado de cuenta anual empieza en cero y no incluye ese comprobante. Además, el cálculo físico considera ventas externas, inversión en actividades y retiros que el detalle anual no enumera como tipos independientes. | En Resumen distinguir caja actual de flujo mensual. Ofrecer el detalle del saldo inicial y explicar diferencias por fecha y concepto. No sumar dos veces anticipos ni crear movimientos ficticios en enero. Verificar estas operaciones con datos de prueba antes de presentar el estado anual como conciliación completa. |
| Media | **Día de cobro distinto.** La consulta de Resultados convierte a hora de Ecuador. El estado de cuenta extrae el día del timestamp almacenado. En 62 de 259 comprobantes, interpretar UTC y convertir a Ecuador cambia el día. Ninguno cambia de mes en esta copia. | Verificar el origen de las fechas históricas antes de cambiar su interpretación. Probar movimientos cercanos a medianoche y fin de año. La diferencia de día potencial no explica el anticipo de diciembre. |

**Dónde se comprobó.** En `LiquidityDetailModal.tsx`, revisar `fmt`, `groupByDescription`, `renderGroupedView` y `handleAddMovement`. Contrastar con `liquidity/PayPersonPanel.tsx`, `cash-statement/CashStatement.tsx` y `GroupsService.addLiquidityMovement`. Para los importes, comparar `ChargesReportsService.getMonthlyMetrics`, `CashStatementService.getYear`, `GroupResultsService.summary` y `capital/group-results.ts`.

## Recorrido y distribución

| Tarea | Fricción actual | Ubicación propuesta |
| --- | --- | --- |
| Entrar a Reportes | Un acceso nativo abre Caja, Fondos y Resultados encima de otras tres pestañas. «Caja» ya es una sección principal de la administración. | Una sola navegación. En Resumen, usar «Comprobar saldo» como acceso contextual a conciliación. |
| Consultar al día | «Deberías tener en caja» y «Capital sin gestión» son cifras útiles. Se encuentran lejos del saldo del mes, que tiene otra fecha de corte. | Mostrar el saldo actual con su fecha y, debajo, el mes elegido. No cambiar la cifra actual al navegar por meses. Mostrar diferencias concretas antes de las fórmulas. |
| Revisar cargos | La cobertura incluye anticipos, abonos y aportes aplicados. El desplegable compara otra vez lo registrado con una previsión ya reducida por anticipos. | Una sola barra de avance por período, con cubierto y pendiente. Mantener el detalle por concepto y un acceso al historial de Caja para identificar el comprobante. |
| Entender cobros y liquidaciones | Se compara lo recibido por fecha con los cargos de un período diferente. El ahorro aplicado no constituye dinero nuevo. | En Movimientos, separar comprobantes recibidos de aplicaciones de ahorro. Conservar la trazabilidad sin repetir otra meta de cobro. |
| Revisar préstamos | «Prestado» es un flujo del mes, «Por recuperar» es un saldo al corte y «Total prestado» acumula el grupo. | Etiquetas «Prestado este mes» y «Pendiente al cierre». Acumulado y rendimiento en Año. Mantener datos históricos cuando se desactive el módulo. |
| Registrar entradas, salidas y devoluciones | Dos acciones de alta y dos historiales. Una descripción se interpreta como persona y todas las salidas se presentan como recuperables. | En Movimientos, una sola alta y detalle de cada operación. Distinguir gasto definitivo de importe por recuperar antes de modificar el modelo. No reclasificar silenciosamente movimientos anteriores. |
| Buscar un movimiento | La lista se filtra, pero saldo, gráfica y desglose conservan el mes completo. «Préstamos» selecciona desembolsos. Los abonos se encuentran en pagos de socios. | Mantener gráfica y saldo con rótulo «Mes completo». Mostrar cantidad y subtotal de coincidencias diferenciado. Renombrar filtros «Desembolsos» y «Otros movimientos». |
| Ver el año | Se enfrentan el total de todos los cargos y otro que excluye capital y gestión. El desglose puede incluir conceptos fuera del total. | Encabezar Año con cobertura del ciclo. Separar el resultado económico de los cobros. Mostrar qué incluye cada subtotal junto al importe. |
| Entender resultados | El gráfico del ciclo siguiente mostró 13 períodos al incluir el diciembre anterior. Dos letras D representan meses diferentes. | Conservar los doce meses del ciclo. Separar y fechar los cobros anteriores o posteriores. Su ubicación visual no debe cambiar el cálculo. |
| Conciliar | «De caja a capital», «Cálculo del capital» y «Entradas y salidas» repiten partidas con diferentes signos y bases. | Un único recorrido desde el efectivo esperado hasta el capital, con desglose bajo demanda. Mantener el control de emisión de préstamos aparte. Comparar registros no equivale a verificar el efectivo real. |
| Consultar Fondos | Se puede abrir la pestaña aun sin financiación individual. El contenido muestra el origen del dinero por operación. | Dentro de Año, ofrecer «Origen de los fondos» si procede. Conservar filtros, estado de cobertura parcial y acceso a operaciones históricas. |
| Simular intereses | Se accede desde cifras de cobros y puede verse un interés simulado junto a un total real. | Vincular desde rendimiento o reparto con el rótulo «Simulación». Mantener valores reales identificables y las reglas aprobadas intactas. |
| Preparar el cierre | Interés, premios cuando aplican, recibos, aprobación y entregas forman un proceso distinto del análisis diario. | Conservar un único acceso en Año. Mantener las restricciones de fecha, revisión de recibos y confirmaciones de acciones económicas. Verificar regreso tras consultar un socio, comprobantes, reversión y reintento de aviso con entorno aislado. |
| Actualizar y volver | En el flujo nativo, actualizar sin caché desmonta el componente que guarda la pestaña. Puede volver a Caja y perder el filtro. En web, cambiar entre las tres secciones reutiliza datos. | Conservar pestaña, mes, filtros y posición al refrescar. Al volver tras una operación, invalidar los datos afectados. Verificar con red lenta y error recuperable en el dispositivo. |

## Coste de apertura

En el grupo local de mayor historial, las dos solicitudes de Resumen ejecutaron 8 consultas del estado de cuenta y 25 de métricas. El estado de cuenta devolvió 408 filas y unos 111 kB de JSON antes de compresión. Se midió la ejecución directa de los servicios, no la latencia percibida en el Redmi. En la vista simulada, cambiar a Movimientos y Año no hizo otras solicitudes una vez cargado el mes. Abrir Ajustes sí solicitó otro historial.

Conservar la reutilización actual. Antes de integrar la conciliación, medir la carga en frío y evitar descargar el informe nativo completo para mostrar un solo saldo. Separar los datos anuales reutilizables de las consultas mensuales si la medición en el dispositivo lo justifica. No retirar el detalle que facilita navegar por meses sin esperar.

## Orden de implementación

1. Corregir signos, pendientes y coherencia de fechas. Añadir pruebas de regresión para los ejemplos anteriores y verificar con importes negativos, parciales y recuperados.
2. Conciliar fuentes y fechas de corte. Mantener separadas las cifras de efectivo, capital, obligaciones y flujo. Comprobar anticipos, liquidaciones, devoluciones, multas y movimientos de actividades.
3. Unificar formularios y navegación sin eliminar las funciones especializadas. Revisar tamaños de texto, retorno de Android, carga lenta y conservación de filtros.
4. Validar el cierre completo en un grupo de prueba aislado, sin envíos externos. Volver a medir el recorrido en el Redmi antes de considerar terminada la reorganización.

## Resolución en la copia local

El informe de la APK usa ahora una lectura consistente del ciclo y calcula la apertura con movimientos anteriores a enero. El dato de caja esperado incluye el historial registrado. La cobertura y las cuotas pendientes se calculan a partir de cargos vigentes. La diferencia de emisión se conserva en conciliación. El saldo de caja y el capital coincidieron con Resultados en los tres grupos comprobados.

Se añadió la migración `1798333300000_liquidity-recovery`. Aplicarla antes de desplegar el backend en otro entorno. Las salidas antiguas continúan admitiendo devoluciones. Las nuevas se registran como gasto salvo que se active «Me lo van a devolver». El servidor comprueba la fecha en Ecuador, el período y el ciclo. Las cifras de inversiones, ventas y retiros se incorporan al reporte móvil. La consulta tradicional sigue disponible para otros consumidores.

El recorrido en el Redmi local incluyó Resumen, Comprobar saldo, Movimientos, salida con y sin devolución, consulta de ajustes, Año, resultados, actualización con filtro de financiación y regreso desde cierre con el botón Atrás. El control de financiación se oculta en grupos sin préstamos ni actividades. No se enviaron formularios de dinero en el teléfono.

Con tablas PostgreSQL temporales, un grupo ficticio y notificaciones desconectadas se verificaron una devolución parcial y otra final, el rechazo de devolver un gasto definitivo, la aprobación de cierre, una entrega parcial, su reversión y una entrega completa. El pendiente final fue cero y se revirtió la transacción. Los escenarios de reintento de aviso se cubrieron con pruebas automatizadas.

En el grupo de mayor historial se pasó de dos solicitudes y 33 llamadas a la base a una solicitud y 25 llamadas, incluidas las de control de la transacción. El cambio entre meses y pestañas utiliza la misma respuesta. Son recuentos de llamadas, sin inferir un porcentaje de mejora de latencia. Quedan fuera de la verificación manual el lector de pantalla, la fuente ampliada y la pérdida de red durante una operación.
