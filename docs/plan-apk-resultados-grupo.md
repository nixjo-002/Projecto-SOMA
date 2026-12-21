# Resultados del grupo y participación del socio en la APK

Propuesta de desarrollo local · 19 de diciembre de 2026 · Sin cambios en las reglas financieras

## Objetivo

Al abrir Grupo, el socio puede entender qué recibió el grupo, qué financió y qué rendimiento se cobró. Al tocar una cifra puede consultar su composición. En su participación distingue el capital que volvió, la ganancia atribuida y lo que podría recibir al cierre. La administración dispone de una vista de conciliación con los permisos vigentes.

## 1. Inventario y criterio contable

Antes de dibujar totales, preparar un caso de referencia por ciclo y documentar los movimientos incluidos y excluidos en cada cifra. Usar el año de savings_groups.cycle_year, la fecha del servidor en Ecuador y el estado del cierre. No agregar un selector de año. El acumulado del ciclo y el detalle mensual deben usar el mismo corte. Registrar por separado período de la obligación, fecha de cobro y vencimiento.

| Pregunta | Cifra que se presenta | Fuente a contrastar |
| --- | --- | --- |
| ¿Cuánto entró? | Entradas efectivas por origen, con ahorro nuevo, devoluciones de capital, intereses, actividades y otros cobros separados | charges-reports.service.ts, group-cash.ts y movimientos de caja |
| ¿Cuánto se prestó? | Desembolsos del ciclo, capital devuelto y saldo de capital pendiente | Préstamos, cargos de capital y registros de financiación |
| ¿Qué intereses produjo? | Interés cobrado, pendiente de préstamos vigentes y estimación de operaciones futuras, en renglones distintos | Cargos de interés, capital-books.service.ts y loan-suggestions.service.ts |
| ¿Qué pasó con las actividades? | Costo financiado, cobros internos y externos, capital recuperado, resultado y estado | extra-activities.service.ts y ventureReturns en capital-books.ts |
| ¿Dónde está mi ahorro? | Aportado, libre en cada bolsa, comprometido, recuperado y rendimiento atribuido | getMemberBooks y capital_fundings |
| ¿Cuánto recibiría? | Escenarios de cierre y diferencia respecto al umbral configurado | loan-suggestions, closeout-capital y distribución anual vigente |

No sumar un comprobante y sus asignaciones como dos entradas. Mostrar los ingresos pendientes de asignación por separado en conciliación. Verificar abonos, pagos con ahorro, compensaciones internas, gestiones adelantadas, entregas de cierre, retiros, egresos, anulaciones y multas según el destino configurado. El capital puede prestarse varias veces. Los desembolsos acumulados pueden superar el ahorro nuevo sin que exista un descuadre.

Una actividad recupera primero su costo. Una operación abierta con capital pendiente no representa por sí sola una pérdida definitiva. Separar la utilidad de las actividades de los intereses de préstamos, incluso cuando el cierre los integre. Verificar las actividades sin costo y la participación del Fondo SOMA. Las simulaciones no alteran la caja ni se suman a cobros reales.

## 2. Datos y permisos

- Reutilizar los cálculos de NestJS y construir respuestas de lectura específicas para el socio. El gateway móvil selecciona campos y la app presenta cifras calculadas. Obtener la identidad de la sesión y verificar pertenencia en el servidor.
- El resumen del grupo es agregado. Excluir liquidez disponible, nombres de prestatarios, datos bancarios de terceros, deudas individuales y comprobantes ajenos. Evitar que la combinación de desgloses reconstruya saldos restringidos. En grupos pequeños limitar desgloses que identifiquen a una persona.
- Para la participación individual, usar getMemberBooks aunque los nuevos depósitos extra estén deshabilitados. Verificar si hay referencias estables de operación y fechas reales de recuperación antes de prometer una cronología. Si solo se conoce el acumulado, mostrarlo como tal. Exponer exclusivamente los aportes del titular. Mantener separadas las cuentas adicionales.
- Para administración, conservar los permisos de grupo en los reportes y en los detalles por préstamo o actividad. Verificar autorización de cada operación. Separar cachés por cuenta, grupo, ciclo y rol. No reutilizar datos administrativos en la vista de socio.
- Comparar operaciones reales con operaciones financiadas. Si faltan registros históricos, indicar cobertura parcial. Para grupos sin bolsas, mostrar únicamente los totales comprobables. No reconstruir participaciones antiguas ni cambiar movimientos. Evaluar si hace falta algún índice solo después de medir.

## 3. Navegación propuesta

1. **Grupo → Resumen.** Cabecera compacta con grupo, ciclo, corte y estado. Entradas, préstamos, intereses y actividades. Un gráfico mensual con alternativa en texto. Conservar reglas y directorio en una sección secundaria.
2. **Grupo → Mi participación.** Ver por cuotas, agasajo y ahorro extra. Desde cada bolsa, consultar operaciones, importe financiado, porcentaje original, capital recuperado, rendimiento atribuido y estado. Los préstamos ajenos llevan un identificador neutro.
3. **Grupo → Proyección al cierre.** Separar cobrado, pendiente y estimado. Explicar los supuestos y si hay poco historial. Mostrar el interés atribuido proyectado, umbral, interés propio pagado, pendiente y brecha según el motor existente. Al aprobarse el cierre mostrar el resultado aprobado y las entregas.
4. **Préstamo → Sugerencia.** Reutilizar la oferta vigente del socio. Mostrar costo, plazo, cuotas y escenarios con y sin préstamo. No garantizar beneficios. Solo precargar el simulador por decisión del usuario. Revalidar vigencia, elegibilidad y plazo antes de enviar. Nunca crear una solicitud al consultar una sugerencia.
5. **Administrar grupo → Reportes.** Conciliación del grupo, movimientos por concepto y origen de financiación. Desde una operación, inspeccionar las participaciones y devoluciones autorizadas. Conservar el acceso desde la tarjeta del grupo.

## 4. Orden de entrega y validación

| Entrega | Condición para darla por terminada |
| --- | --- |
| A. Auditoría con datos locales | Tabla de conciliación reproducible para 2026 y 2027, diferencias explicadas y fuentes documentadas. Caso sintético si todavía no hay operaciones suficientes. |
| B. Resumen colectivo | Al tocar una cifra se entiende su composición y el acumulado coincide con sus meses. Validar el prototipo en el Pixel 7. |
| C. Participación y trazabilidad | Seguir una aportación hasta un préstamo y una actividad, incluyendo recuperación parcial. La suma de participaciones y Fondo SOMA cuadra al centavo. |
| D. Proyección y oferta | Paridad con el motor anual, distinción entre real y estimado, oferta vencida o ausente sin acción de solicitud sugerida. |
| E. Reportes administrativos | Permisos negativos entre grupos y cuentas, conciliación de caja y navegación al origen. |
| F. Rendimiento y revisión | Medir primera apertura, reapertura, llamadas y memoria en la variante local rápida, con uno y diez grupos. Revisar capturas con el usuario antes de integrar. |

Pruebas mínimas con Jest y Vitest y revisión visual en el emulador. Incluir ciclos futuros, enero con cuota adelantada, ciclos cerrados, pagos parciales, interés condonado, redondeo, actividades con pérdidas y ventas externas, aportes históricos de miembros suspendidos o liquidados, Fondo SOMA, ausencia de proyección y desconexión. Verificar que retirar permisos o cambiar de cuenta impida acceder a los detalles anteriores.

Cargar el resumen al abrir Grupo. Pedir detalles y proyecciones bajo demanda, compartir solicitudes simultáneas y mostrar fecha de la última copia cuando no haya conexión. Actualizar después de pagos, desembolsos y cierre. Evitar consultas periódicas en segundo plano y descargar el libro completo para cada grupo en Inicio.

La primera entrega es de lectura y pruebas locales. La publicación, cambios en producción o redefiniciones de permisos requieren una decisión posterior del usuario.

## Verificación de la primera entrega local

En Grupo, abrir Resumen y tocar el origen de las entradas para revisar los meses por fecha de registro en Ecuador. Los cobros anticipados conservan su mes real. El dato de intereses es lo aplicado a cuotas de interés sin multas. Las transferencias internas pueden explicar parte del cobro sin aumentar las entradas.

En Administrar grupo → Reportes → Resultados y conciliación, comparar las dos bases con el mismo corte de registros. La caja física parte de comprobantes y descuenta entregas de gestión. La base para préstamos parte de asignaciones, excluye gestión, incorpora traspasos y descuenta adelantos. Para reproducir la conciliación, a la base de capital se le resta el recaudado computable, se agregan los comprobantes y los adelantos y se restan las entregas de gestión. La diferencia entre desembolsos y cuotas emitidas se informa por separado.

Se verificó en el emulador el ciclo cerrado sin bolsas y el futuro sin operaciones, la respuesta sin oferta y la conciliación. Queda por revisar visualmente con operaciones financiadas y una propuesta vigente, y medir el rendimiento con diez grupos. Las pruebas sobre la copia local son de lectura. No registrar operaciones para poblar el historial.

## Segunda revisión en el Pixel 7

Se probó la interfaz con datos ficticios aislados. En un préstamo de $100, el socio financió $25 con cuotas y $10 con ahorro extra. Al elegir ahorro extra se mostraron $10 financiados, 10 % de participación, $5 recuperados, $5 por recuperar y $0,50 atribuidos. Una actividad financiada solo por cuotas desapareció de ese filtro. El estado de recuperación depende de los centavos devueltos, incluso si la barra redondea al 100 %.

Se comprobó la tarjeta de una propuesta de $100 con $10 de intereses y tres cuotas estimadas de $36,67. El total se obtiene del capital y los intereses. La revisión visual no envió solicitudes ni ejercitó la aceptación de una oferta real. Se restauró la aplicación local. Quedan pendientes la verificación integral con una oferta vigente y la medición de rendimiento con diez grupos.

## Panel compacto y verificación de propuestas

La prueba de `mobileGateway.test.ts` usa grupos abiertos con doce cuotas. Cada tarjeta se compara con la ficha completa. Para un grupo, la respuesta ocupó 288 bytes frente a 7.253 de la ficha. Para diez grupos, 2.871 bytes frente a 72.530. Son tamaños JSON sin compresión. El cálculo anterior excluye el peso de la lista inicial. La aplicación pasa de una petición de lista más una por grupo a una petición para todas las tarjetas. El gateway verifica la sesión y consulta grupos, cobros, préstamos y reloj. Por cada cierre congelado consulta además su liquidación individual.

En la copia local se compararon los cobros y préstamos de 38 usuarios en 60 membresías con las consultas individuales, sin diferencias. Se mantuvo la cobertura de gestión sobre los cobros y la restricción a las membresías del titular.

En el Pixel 7 de desarrollo, con tarjetas ficticias ya en memoria, se midió el tiempo desde el montaje hasta el evento de disposición de la lista. Con un grupo se observaron 74, 39 y 23 ms, con diez se observaron 77, 72 y 71 ms. Android informó entre 320.150 y 321.597 KB de memoria proporcional del proceso con uno y entre 325.110 y 330.293 KB con diez en la misma sesión. Las mediciones incluyen las herramientas de desarrollo. No estiman el tiempo de red ni el consumo en una compilación de distribución.

Una propuesta se comprueba al seleccionarla, simularla y confirmar. Se compara el vencimiento y la opción vigente del servidor y se comprueba el interés del calendario. Cambiar el plazo o monto convierte la propuesta en una solicitud manual. El simulador aislado cargó $100 por dos meses y mostró dos cuotas de $55. Se comprobó el bloqueo al vencer antes de confirmar con servicios simulados. No se enviaron solicitudes reales.

## Revisión visual en SOMA local

En la variante de desarrollo con identificador Android `site.bancasoma.app.local`, abrir «Explorar grupo de demostración» en el selector de cuentas o al final de «Mis grupos». «Salir» o Atrás cierra la vista. El ejemplo Los Cedros usa datos ficticios en memoria, sin leer sesiones ni escribir movimientos. No permite solicitar préstamos. El ejemplo representa rendimientos atribuidos y escenarios de reparto antes del cierre.

1. En Resumen, elegir junio y comprobar $1.190 de entradas sobre $5.300 acumulados. Los intereses cobrados y las utilidades de actividades se pueden desplegar por separado.
2. El capital en uso suma el capital de cuotas de préstamo por cobrar y el costo pendiente de actividades abiertas. Los $2.000 se dividen en $1.800 y $200. El capital prestado acumulado es $3.200. Las actividades archivadas, los intereses por cobrar y la gestión no se incluyen en el indicador.
3. En Mi dinero, revisar el préstamo de abril y filtrar por ahorro extra. El aporte de esa bolsa es de $20, con $10 recuperados y $2 de rendimiento. En conjunto las tres operaciones dejan $70 en uso y $22 de rendimiento atribuido.
4. En Mi cierre, revisar la entrega estimada de $379,20. Incluye $240 de cuotas, $50 de agasajo, $67,88 de ahorro extra con su rendimiento y $21,32 del reparto de intereses. Los $150 de aportes pendientes ya están incluidos. La barra de ahorro mide cuotas y agasajo y excluye el ahorro extra.

### Mi cierre y solicitud de préstamo

La pantalla da prioridad a la entrega estimada. El detalle «¿Cómo se calcula?» explica la regla del grupo. En el ejemplo se atribuyen $32,29 y se estima un reparto de $21,32. La meta de $20,99 deja una diferencia de $2,99 después de considerar $12 pagados y $6 pendientes. Esa diferencia no es una deuda. El ejemplo de Los Cedros valora la rifa con la recuperación actual y supone tres préstamos de $200 por mes de julio a noviembre. Desde backend, `node_modules/.bin/ts-node scripts/demo-closing.ts` regenera los datos del ejemplo mediante el mismo cálculo del servidor.

En grupos activos con bolsas se proyectan los préstamos según el ritmo del grupo y se incluyen los aportes pendientes del ciclo. Se utiliza la configuración de devolución de agasajo. Se excluyen premios futuros y no se simulan otras solicitudes sugeridas. Cuando el cierre esté aprobado se usan los valores del cierre y las entregas. Si no hay estimación, se muestra el progreso del ahorro sin inventar importes.

La comparación interactiva de préstamos se retiró. Al revisar una solicitud, una consulta independiente compara el reparto con y sin el préstamo de ese monto y plazo, restando los intereses adicionales. La consulta no crea solicitudes y se descarta si el costo difiere del calendario. La estimación no condiciona la aprobación ni el envío.

## Historial individual en la APK local

En Mi dinero, «Ver todos mis movimientos» consulta el historial solo al abrirlo. Ahorro muestra los aportes aplicados sin multas, traspasos y retiros entregados. El período del cargo puede diferir del día de pago. Es un historial de movimientos, no una conciliación del saldo con ajustes administrativos.

Operaciones agrupa por día, operación y tipo, con desglose por bolsa. «Seguir esta operación» reúne la financiación y los cobros atribuidos al socio sin revelar el prestatario. El registro identifica la bolsa financiadora, sin vincular cuotas individuales a préstamos. Las recuperaciones diarias se calculan por diferencia de acumulados. Si faltan fechas fiables o las cifras no coinciden con el libro, se advierte de cobertura parcial y se omite el detalle dudoso. Los grupos sin libros individuales solo muestran ahorro.

En Los Cedros, comprobar que el préstamo usó $120 y que cada uno de los dos abonos recuperó $30 de capital y generó $6 de ganancia atribuida. Queda pendiente validar con una cuenta vinculada que tenga operaciones financiadas en la copia local.

## Reportes de administración en la APK local

Desde Administrar grupo → Reportes → Resultados y conciliación se accede a Caja, Financiación y Resumen. Caja explica el paso del saldo registrado al capital sin gestión. La comprobación aritmética se realiza en centavos y no verifica el saldo bancario externo. Financiación suma los importes registrados por bolsa, permite filtrar préstamos o actividades y consulta los financiadores al abrir el detalle. El acumulado incluye capital reutilizado. Se mantienen los permisos de las rutas administrativas existentes.

En la demostración local, abrir Administrar desde Los Cedros. La caja de $1.420 incluye $40 de gestión aún sin entregar y $30 sin asignar. El capital sin gestión es $1.350. Los $3.800 financiados corresponden a $3.200 de préstamos y $600 de actividades. Los financiadores ficticios se agrupan para simplificar el ejemplo. Queda pendiente el recorrido con sesión administrativa vinculada y operaciones financiadas.

## F. Primera medición de navegación local

Inicio, ficha de grupo y resumen colectivo pueden reutilizar una respuesta en memoria durante menos de diez segundos desde la recepción, en la misma sesión, cuenta y ruta. Al refrescar manualmente se consulta el servidor. Las escrituras correctas mediante la API móvil invalidan la reutilización en la próxima lectura. Una actualización desde otro dispositivo se verá tras refrescar o volver a entrar vencida la ventana. No se añade sondeo periódico. Los reportes administrativos quedan fuera de esta optimización.

Desde mobile ejecutar `node_modules/.bin/vitest run src/offline`. La prueba de navegación abre el panel y recorre dos veces todos los grupos, volviendo al panel tras cada visita. Con API simulada y todas las visitas dentro de la ventana, las consultas pasan de 5 a 2 para un grupo y de 41 a 11 para diez. La primera lectura del panel sigue haciendo una consulta. No incluye rutas de detalle adicionales ni mide latencia de red.

En Pixel 7 con cliente de desarrollo, la demostración de un grupo registró 18 cuadros tardíos de 38 al abrir y alternar seis veces las vistas. La memoria PSS del proceso pasó de 465252 a 482789 kB durante esa muestra. La demo usa datos estáticos. Falta medir apertura y reapertura con sesiones representativas de uno y diez grupos en una compilación optimizada y revisar el coste de dibujar las pestañas.

### F. Dibujo y reapertura en Pixel 7

Se conserva el desplazable al cambiar las pestañas del grupo. Los enlaces desde el contenido vuelven arriba. Mientras la vista del grupo siga montada, Mi dinero y Mi cierre comparten consultas simultáneas y reutilizan respuestas en memoria durante diez segundos. El refresco, las escrituras de la API móvil y el cambio de sesión invalidan esa reutilización. No se persisten esos detalles.

Muestra local con JavaScript minificado y desarrollo desactivado en el cliente Android debug. Se habilitó temporalmente la demo y se retiró la instrumentación tras medir. En doce cambios entre Mi dinero, Mi cierre y Resumen, Android gfxinfo registró medianas de 32 ms antes y 17 ms después. El percentil 95 pasó de 61 a 65 ms y quedaron 28 cuadros tardíos de 41. Las muestras son pequeñas y contienen distinta cantidad de cuadros. Persisten saltos.

En procesos separados se montaron PanelScreen y GroupCard con datos sintéticos en memoria, un grupo administrable y los demás comunes. Desde la pulsación hasta onLayout del contenedor, sin red ni animación de apertura, se obtuvo lo siguiente.

| Grupos | Primera apertura | Tres reaperturas | PSS tras la última apertura |
|---|---|---|---|
| 1 | 36 ms | 34, 33, 31 ms | 293497 kB |
| 10 | 86 ms | 30, 54, 30 ms | 299737 kB |

PSS corresponde al proceso completo. Falta medir con cuenta vinculada, red y datos reales. Las pruebas de groupPages.test.ts cubren lecturas simultáneas, reapertura, caducidad, errores, sesión, cambios y respuestas tardías.

### F. Cambio entre secciones ya visitadas

La APK monta Resumen, Mi dinero y Mi cierre en la primera visita a cada sección. Conserva la selección y el contenido mientras se permanece en la vista del grupo. Al cambiar de cuenta, sesión, grupo o ciclo se crea una vista nueva. Las secciones ocultas quedan fuera de accesibilidad y no comienzan consultas. Al volver se comprueba la vigencia de los datos. El refresco conserva el contenido visible mientras espera la respuesta y descarta el detalle si falla la consulta.

En el Pixel 7 se compararon dos recorridos de la demo con JavaScript minificado. Cada recorrido comenzó en Resumen y repitió diez veces Mi dinero, Mi cierre y Resumen con 310 ms de pausa tras cada toque. Se reinició gfxinfo antes de los 30 toques y se consultó meminfo al terminar.

| Medida | Referencia | Secciones conservadas |
|---|---:|---:|
| Mediana por cuadro | 19 ms | 16 ms |
| Percentil 95 | 48 ms | 32 ms |
| Cuadros tardíos | 71 de 89 | 60 de 79 |
| PSS total al final | 322641 kB | 315089 kB |

Es una muestra de dibujo con datos ficticios. Los tiempos por cuadro no miden la latencia de la red ni el tiempo de apertura de la APK. No permiten concluir que haya ahorro de memoria. Persisten cuadros tardíos. Se comprobó el filtro Cuotas al volver de Mi cierre y, en una prueba temporal con respuestas simuladas, la carga bajo demanda, la actualización manual y el cambio de cuenta.

## Seguimiento de pagos desde la APK

Pagos destaca primero los cargos vencidos o el siguiente vencimiento y conserva el desglose especial de enero anticipado. Se puede elegir una imagen de la galería, tomar una foto o abrir una imagen o un PDF de una página. Al compartir desde Android, el socio elige el grupo si pertenece a varios. La búsqueda aparece a partir de cuatro grupos. La lectura automática ocurre después de confirmar el envío.

El historial contiene hasta 30 envíos móviles del socio en ese grupo. La cifra leída en la imagen puede diferir del abono. El abono personal suma asignaciones reales a cargos propios, con multas incluidas. Para indicar un sobrante se exige coincidencia del grupo, del socio reconocido y del monto leído con el comprobante registrado. Se descuentan todas las asignaciones, incluidas las familiares. No se muestran nombres, cargos de terceros, texto OCR, notas internas ni identificadores de otros envíos. Los descartes automáticos conocidos tienen mensajes específicos. Un descarte manual remite a la administración.

Se consulta el estado al abrir Pagos, al regresar a primer plano con comprobantes pendientes y al tocar Actualizar estado. El procesamiento tiene hasta cuatro comprobaciones adicionales por apertura, espaciadas seis segundos, solo en primer plano. La revisión manual no activa sondeo continuo.

La demostración local está en Ver pagos de ejemplo. Validar $42 leídos, $25 de abono y $17 sin asignar. La copia local no tenía envíos móviles. Se validaron la consulta de solo lectura y casos sintéticos con diversos repartos familiares. Falta el recorrido con cuenta vinculada, comprobante de prueba y OCR de extremo a extremo.
