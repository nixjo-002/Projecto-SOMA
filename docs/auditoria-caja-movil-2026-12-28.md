# Auditoría de Herramientas de Caja en el móvil

Se revisaron las ocho entradas del menú en un Redmi con SOMA local. El caso de prueba fue abrir enero del siguiente ciclo desde diciembre del año anterior, con un comprobante anticipado distribuido entre varios cargos. Se consultaron las asignaciones locales en modo de lectura. Se omiten identidades, importes reales, números de referencia y capturas privadas.

El objetivo fue comprobar si una persona puede averiguar cuánto se cobró, a qué mes corresponde y qué puede hacer a continuación. No se enviaron formularios financieros ni se modificaron permisos. Las 47 pruebas de los nueve archivos seleccionados del frontend complementan el recorrido. No cubren la superposición de ventanas en el teléfono.

## 1. Crear cargos del ciclo

**En el Redmi.** Se distinguen conceptos y meses. El resumen inferior indica cuántos cargos ya existen y desactiva la creación si todos existen. El acceso se llama «Crear cargos del ciclo» y al abrirlo cambia a «Crear valores del año». El botón inactivo ocupa dos líneas aun cuando ya se explicó que no hay novedades.

**En código.** En `CycleChargesPanel.tsx` la búsqueda limita las filas visibles. Pulsar la cabecera de un concepto cambia la selección de todos los socios activos elegibles. La aclaración está en el atributo title, difícil de descubrir al tacto.

**Comprobación de salida.** Buscar a un socio, tocar una cabecera y comprobar que el alcance se conoce antes de cambiar la selección. Indicar cuántos seleccionados quedan fuera del filtro. Con todo creado, mostrar el estado «Ciclo al día» y una acción para volver.

## 2. Revisar aportes

**En el Redmi.** Desde enero aparece diciembre. El total anual muestra dinero cobrado y el mes indica cero con una lista de «Sin cargo». En el grupo probado diciembre está excluido de las cuotas. La acción «Crear valores del año» parece inerte hasta cerrar la vista. Otras acciones quedan a la derecha, parcialmente visibles.

**En código.** `annual/AnnualMatrix.tsx` toma el mes de la fecha actual y el año del ciclo. Sus totales se calculan sobre las filas filtradas. `PagosTab.tsx` monta el creador antes del modal anual y ambos usan la misma altura de apilamiento.

**Comprobación de salida.** Entrar desde enero y desde marzo. Conservar el mes elegido, el filtro y la posición al regresar. En diciembre diferenciar «Mes sin cuota» de «Falta crear el cargo». Identificar los subtotales durante la búsqueda. Abrir el creador con un toque y regresar sin ventanas pendientes.

## 3. Cuotas de gestión

**En el Redmi.** Se repiten el mes equivocado y el creador oculto. Al tocar un nombre, «Deudas pendientes» aparece solo al cerrar Gestión. El término interno adminFee se muestra en el subtítulo. El estado de entrega a la administración está después de todo el padrón. Los nombres de algunos meses se parten en dos líneas.

**Comprobación de salida.** Distinguir arriba «Cobrado a socios», «Entregado» y «Próximo corte», usando los datos del panel existente. Conservar el desglose de anticipos y coberturas. Verificar que el nombre abre el pago y la flecha abre el detalle, sin superposición. Mantener la configuración y las reglas actuales de transferencia.

## 4. Actividades del grupo

**En el Redmi.** La primera vista dedica la pantalla a socios sin cargo. Crear actividad abre el teclado inmediatamente. El selector de unidad y el campo del nombre caben. La cifra llamada «Capital disponible» supera el saldo de las bolsas mostrado en Capital.

**En código.** `ActividadAnnualModal.tsx` usa efectivo físico, mientras que el servidor financia con las bolsas en grupos que las tienen activas. En `CreateActivityModal.tsx`, seleccionar todos incluye también filas ocultas. El límite de inversión se omite cuando el máximo es cero. No se intentó financiar una operación.

**Comprobación de salida.** Probar una inversión superior al capital libre e inferior al efectivo físico en una base aislada. Mostrar el límite financiable correcto antes del envío. Diferenciar cero de carga fallida. Sin actividades, priorizar crear o consultar historial. Comprobar la selección filtrada.

## 5. Préstamos y solicitudes

**En el Redmi.** Resumen, Calendario, Solicitudes y Camino al 65 % abren. Los títulos se quiebran cada dos o tres letras. Historial y la acción de nuevo préstamo compiten por el ancho. En Solicitudes aparece un control de descarga desactivado para un historial vacío. El calendario abre diciembre.

**Comprobación de salida.** Separar navegación y acciones. Probar a 320 y 360 píxeles, con texto ampliado y con la vista del 65 % habilitada y deshabilitada. Ninguna palabra debe quedar dividida en sílabas por falta de espacio. Conservar la metodología de intereses. No se aprobaron solicitudes ni se enviaron mensajes.

## 6. Consultar capital

**En el Redmi.** El gráfico, las bolsas y el detalle de dinero invertido son legibles. El retorno a Herramientas funciona. «En caja hoy» se confunde con todo el efectivo del grupo. La diferencia observada coincide con la gestión cobrada.

**Comprobación de salida.** Conciliar efectivo, gestión y fondos disponibles con los cálculos existentes en `backend/src/capital`. Probar además un caso con adelantos y otro con fondos invertidos. Evitar una resta fija que suponga que toda diferencia es gestión.

## 7. Historial de pagos

**En el Redmi.** Se encuentra y se expande el comprobante anticipado. La referencia se parte, la acción de eliminación queda parcialmente cortada y el último decimal salta de línea en asignaciones con nombres largos. Los periodos aparecen como códigos.

**En código.** `VoucherHistory.tsx` filtra los 300 comprobantes más recientes. Un fallo inicial puede terminar en el mismo estado que una búsqueda sin resultados.

**Comprobación de salida.** Mostrar fecha de recepción y mes de aplicación con etiquetas distintas. Permitir que se ajuste el nombre y reservar una columna indivisible para el importe. Verificar el total de las asignaciones, búsquedas sin resultado, error de red y reintento. Mantener la confirmación de anulación.

## 8. Eventos y alertas

**En el Redmi.** Enero muestra «Sin eventos este mes» aun con aportes de enero pagados en diciembre. Enero tiene deshabilitado el retroceso, coherente con el límite anual.

**En código.** `backend/src/events/events.service.ts` filtra pagos por fecha del comprobante, muestra la hora de creación y calcula el estado parcial a partir de saldos actuales hasta el periodo consultado. No constituye una foto histórica del saldo al cobrar.

**Comprobación de salida.** Mostrar «Sin movimientos registrados en este mes» precisando la fecha utilizada. Permitir localizar los anticipos aplicados al mes dentro del mismo grupo y ciclo, sin duplicar el cobro. Probar un abono seguido por cancelación total y distinguir saldo actual de estado al registrar.

## Orden recomendado

1. Preservar el periodo de Caja, resolver la navegación entre ventanas y alinear el límite financiable.
2. Corregir Préstamos e Historial en pantallas pequeñas y aclarar el alcance de selecciones masivas.
3. Hacer visibles anticipos, estado de gestión, totales filtrados y errores de carga.
4. Repetir el recorrido con permisos de administrador de grupo, datos de prueba vacíos y con deuda parcial. Verificar todas las escrituras únicamente en un entorno desechable.
