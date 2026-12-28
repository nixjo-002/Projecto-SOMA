# Administración de grupos en Android · Comprobantes de WhatsApp

Revisión del 27 de diciembre de 2026 sobre la base `f2d0a5e8`. La intervención cubre la bandeja del administrador general, el formulario nativo que también abre Caja y las opciones avanzadas de cobro de un comprobante. La revisión de código y las simulaciones se hicieron sin teléfono, sin servicios de negocio y sin enviar pagos ni mensajes.

## Recorrido revisado

| Paso | Fricción encontrada | Comportamiento implementado |
| --- | --- | --- |
| Buscar | Dos envíos del mismo importe y socio eran difíciles de distinguir. | Búsqueda por términos combinados, incluidos nombre, grupo, banco, importe y referencia. La referencia aparece en la fila. La búsqueda conserva los identificadores originales. |
| Abrir | Una imagen fallida podía llevar a tocar el botón de reprocesar. | Recargar solo la imagen es independiente de reprocesar. Cada detalle se monta con su propio identificador para aislar mensajes, errores de imagen y diálogos. |
| Reprocesar | La lectura puede terminar registrando el pago. | Se advierte del posible registro automático antes de pedir el reprocesamiento. Se bloquean toques repetidos durante la solicitud y se consulta el estado actualizado. |
| Descartar | Elegir el motivo enviaba la decisión inmediatamente. | La segunda decisión muestra motivo y contexto. El aviso depende de si SOMA había prometido una respuesta. Retirar sin aviso conserva su propia confirmación. |
| Asignar | Al abrir el pago se perdía el mensaje y al desplazarse se perdía la diferencia por asignar. | Grupo, mensaje, foto ampliable y resumen fijo. La imagen debe cargar antes de revisar. Una foto fallida puede recargarse sin iniciar un nuevo procesamiento. |
| Corregir | Al escribir otro importe se borraba la distribución manual. | Se conservan las líneas editadas. La sugerencia se recalcula automáticamente mientras no haya ediciones manuales. Restablecerla pide confirmación. |
| Familia y anticipos | Se escribía cargo por cargo y los vencimientos futuros se abrían para todos. | Añadir aplica al cargo elegido el menor entre saldo disponible y capacidad restante, en centavos. Quitar libera el importe. Cada persona despliega sus futuros por separado. Se conserva la prioridad del remitente y el desglose de multas. |
| Volver | Cerrar la revisión desmontaba todo el reparto. | Atrás desde la confirmación vuelve a editar. Abandonar cambios o pasar a las opciones avanzadas advierte del descarte. Cancelar desde la bandeja recupera la ficha elegida. |
| Registrar | No se identificaba el pago al regresar a la bandeja. | Resumen tras el éxito y acceso al siguiente pendiente dentro del filtro cuando la actualización haya sido verificada. La consulta de un intento anterior se distingue del cobro actual. |
| Opciones avanzadas | El pie web permitía solicitar $10 con $40 recibidos y sin revisar. En pantallas estrechas el encabezado familiar desplazaba los cargos fuera del área útil. | Encabezado y cargos comparten desplazamiento móvil. El pie indica la diferencia, bloquea ediciones abiertas, exige cuadre y confirmación, y vuelve a comparar el total de los cargos recalculados antes de enviar. |

## Alcance financiero y límites

- La bandeja solicita hasta 100 registros recientes y presenta hasta 25 resueltos. El buscador filtra los datos recibidos. No equivale a un buscador histórico. Un comprobante fuera de la ventana después de reprocesar no se da por pagado por su ausencia.
- La aplicación conserva el bloqueo para duplicados, remitentes ambiguos y envíos sin grupo claro. Se conserva el monto detectado cuando existe. Una discrepancia requiere revisar el comprobante. No se carga dinero a un familiar por coincidencia telefónica.
- El borrador vive durante la edición en memoria. No se transporta a la vista web ni se conserva al cerrar el proceso de la aplicación. El identificador persistente de un intento nativo sigue destinado a comprobar su resultado sin reenviar el dinero.
- El control del importe añadido al formulario avanzado es de interfaz. El endpoint web de pago por lote sigue sin aportar la misma identificación de intento y revalidación del remitente que el flujo nativo. Queda pendiente la paridad del servidor, incluida una prueba concurrente contra PostgreSQL. No se modificaron el backend, las reglas de asignación automática, las migraciones ni los registros existentes.

## Evidencia y pruebas pendientes

Las pruebas de `receipts.test.ts` y `paymentPlan.test.ts` cubren búsqueda, orden de pendientes, multas, centavos, cambios de importe y reparto familiar. `PaymentPanelFooter.test.tsx` intercepta la red y verifica faltantes, excesos, edición activa, cancelación, recálculo y confirmación de la referencia exacta.

En una simulación local adicional se montaron NativeReceipts, ManualPayment y SomaDialog con controles y red simulados. Con dos transferencias iguales de $42 se eligió la segunda, se cancelaron reprocesamiento y descarte, se repartieron $21 por persona, se volvió a editar y se descartó el borrador. Al repetir y confirmar se observó una sola petición simulada con la segunda referencia y dos líneas de 2100 centavos. El botón de siguiente pendiente abrió la primera referencia.

Antes de distribuir Android, comprobar en un entorno aislado con datos de prueba lo siguiente.

1. Abrir el teclado con letra grande y una familia larga. Verificar que se pueda editar el último cargo, leer el saldo y cerrar la foto sin perder los valores.
2. Cancelar y reabrir un comprobante con foto ilegible, probar un envío sin importe y comprobar un anticipo elegido explícitamente. Revisar el comportamiento de Atrás de Android, la X y el fondo.
3. Interrumpir la respuesta al registrar. Recuperar el intento desde Caja y verificar un solo asiento, su comprobante y el aviso simulado. Repetir con cambio de saldo, vínculo o permisos antes de guardar.
4. Comprobar los dos caminos de descarte y los resultados de reprocesar cuando sigue pendiente, se aplica o falla. Verificar que recargar la foto no invoque el procesamiento.
5. Probar el acceso delegado y la bandeja general por separado, con copias sin conexión y al recuperar la red. Revisar el regreso desde las opciones avanzadas y la continuidad del filtro en el recorrido nativo.

## Segunda revisión local · Bandeja y abono por persona

La bandeja separa «Asignar» y «Revisar». Para aparecer en «Asignar» se requieren permiso de registro, socio, grupo, imagen e importe positivo, sin reintento de lectura pendiente. Es un filtro visual. El servidor sigue decidiendo qué acciones admite cada registro. La búsqueda incluye el mensaje y la causa. «Siguiente pendiente» respeta la selección visible.

«Abonar hasta hoy» distribuye el importe indicado solo entre los cargos de la persona elegida, desde el vencimiento más antiguo. Respeta los abonos anteriores y deja cualquier exceso disponible. Para repartir a familiares se deben cubrir primero los cargos exigibles del remitente. Los anticipos requieren selección explícita. «Deshacer último abono» restaura el reparto anterior mientras no haya una nueva edición. Estas acciones modifican el borrador local y el registro sigue requiriendo confirmación.

Se probaron 166 casos móviles, tipos, lint y exportación local de Android y web. Una simulación adicional con datos ficticios verificó el paso por filtros sin resultados, búsqueda por referencia, abono por persona, deshacer, cancelar y volver a asignar. Queda pendiente verificar en Android el uso con teclado, desplazamiento y tamaño de letra grande. No se usó el dispositivo ni se generó un instalador en esta revisión.

## Tercera revisión local · Recuperación, datos desactualizados y cobertura de la bandeja

Base revisada `bc173244`. Se reprodujeron seis situaciones con datos ficticios. El orden corresponde al riesgo de interpretar mal el estado de un pago. No se confirmó ningún movimiento real. Las correcciones de esta sección son propuestas.

### 1. Caja atribuye la comprobación anterior al envío abierto

- **Reproducción.** Dejar un intento manual de $10 sin comprobante y abrir el envío B02 de $42 del mismo socio y grupo desde los pendientes de Caja. Elegir asignación manual y comprobar el registro. Simular que el servidor confirma el intento anterior.
- **Resultado.** La única solicitud de escritura simulada durante esa comprobación fue la consulta del intento anterior. `ManualPayment.check` entrega un identificador de comprobante ausente. `ReviewSheet` sustituye esa ausencia por el identificador de B02 y comunica «Pago registrado». `PendingQueue` incluye B02 entre los resueltos locales hasta que se vuelva a consultar. La recarga de Caja puede corregir la lista. No se demostró un cobro de $42, un doble asiento ni un vínculo persistido por error.
- **Prueba de aceptación.** Distinguir entre recuperar un intento previo y registrar el comprobante actual. Si las referencias no coinciden, informar del importe realmente comprobado, consultar los saldos y mantener B02 disponible si sigue pendiente. Repetir con intento sin foto, foto local, otro envío de WhatsApp y el mismo envío.

### 2. «Al día» puede ocultar un pendiente antiguo

- **Reproducción.** Ordenar 101 envíos por llegada descendente. Resolver los primeros 100 y dejar pendiente el más antiguo. La prueba pasó a `buildReceiptsView` primero los 100 recientes y después los 101.
- **Resultado.** El contador pasó de cero a uno. `mobileGateway.ts` solicita 100 filas a `listRecent`, que limita el historial antes de separar pendientes y resueltos. `ReceiptSummary` interpreta el cero como «Al día». El buscador tampoco alcanza el envío 101. El límite de 25 resueltos visibles es independiente.
- **Prueba de aceptación.** Obtener el total abierto sin depender del límite de históricos. Consultar pendientes por páginas con orden estable. Hasta conocer el total, indicar «Sin pendientes entre los envíos consultados». Probar un envío antiguo sin identificar y otro con socio conocido.

### 3. La bandeja muestra una cifra que Caja pide verificar

- **Reproducción.** Entregar a la vista un registro con lectura inicial de $42 y segunda lectura de $24 en la evidencia del diagnóstico.
- **Resultado.** La bandeja muestra $42. La consulta de Caja en `listPendingForGroup` descarta el importe ante discrepancia y `reviewedReceipt` también retira el monto sugerido en la ficha. La vista general usa directamente `parsed_amount`. La prueba simuló la entrada de la vista, sin ejecutar el reconocimiento de una fotografía.
- **Prueba de aceptación.** Mostrar «Monto por verificar» en las dos entradas. No sugerir ninguna de las lecturas ni ofrecer la referencia como lista para asignar. Conservar la foto y requerir un importe explícito. Comprobar también dos lecturas iguales.

### 4. Una respuesta perdida permite reprocesar sin comprobar el resultado

- **Reproducción.** Confirmar «Reprocesar» y simular pérdida de la respuesta. Confirmar de nuevo sin actualizar la bandeja.
- **Resultado.** Se capturaron dos solicitudes simuladas al mismo reprocesamiento. `ReceiptSheet.act` libera el bloqueo tras el error y conserva la verificación previa. El servidor tiene controles de concurrencia y estado. Dos solicitudes no equivalen a dos cobros.
- **Prueba de aceptación.** Si la respuesta es incierta, volver a consultar el estado antes de habilitar otro intento. Diferenciar en curso, registrado, descartado, pendiente y desconocido. Si el registro no está en la página reciente, no deducir su desenlace.

### 5. Una ficha ya resuelta vuelve a ofrecer «Registrar pago»

- **Reproducción.** Abrir B02 desde la bandeja y simular que la consulta del socio ya no incluye B02. Cerrar el mensaje de indisponibilidad.
- **Resultado.** El formulario impidió el registro. El detalle anterior volvió a ofrecer el botón por conservar su copia previa. La ausencia en la consulta del socio tampoco prueba por sí sola que se haya pagado.
- **Prueba de aceptación.** Al volver de una referencia no disponible, revalidar antes de mostrar acciones y explicar el resultado. Repetir con cambio de socio, cambio de grupo, descarte y pérdida de red.

### 6. «Siguiente pendiente» salta el comprobante actual al recuperar otro pago

- **Reproducción.** Abrir B02 desde la bandeja general con B01 también pendiente y repetir el intento de $10 del primer caso.
- **Resultado.** La bandeja general sí indica que se comprobó otro pago, pero al pulsar «Siguiente pendiente» abre B01. `finish` recibe como referencia de avance la de B02 si el intento anterior carece de identificador de envío.
- **Prueba de aceptación.** Ofrecer «Continuar con B02» tras validar que sigue pendiente y reservar el avance para cuando B02 esté resuelto. Probar con búsqueda activa y con B02 como único resultado.

### Controles que respondieron bien

- Foto fallida, reparto familiar y recarga de la imagen. El formulario conservó las cifras y solo permitió revisar tras cargar la foto. Sin petición de registro.
- Respuesta perdida del pago manual. Se observó un envío del pago y una consulta posterior del intento. No se volvió a enviar el reparto. También se simuló un intento cerrado sin registrar.
- Barrido de 6 500 importes, de $0,01 a $65,00 en pasos de un centavo, con dos personas que debían $21 cada una, incluida una multa de $1 por persona. Se verificó prioridad del remitente, abono explícito al familiar, sobrante y bloqueo de confirmación cuando el reparto no cuadraba.
- Pasaron 51 pruebas móviles y 107 del frontend seleccionadas para gestión, pagos, comprobantes y comunicación con la API. Las simulaciones adicionales usaron componentes con controles sustituidos y red ficticia en un entorno local temporal. No prueban la presentación física en Android, la persistencia real en PostgreSQL ni el envío de mensajes.
