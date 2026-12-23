# Seguimiento de la auditoría de Android 0.8.0 (17)

El informe del 21 de diciembre de 2026 parte de `a268d60`. Prioriza la certeza del saldo, la continuidad entre roles y la medición de rendimiento. Cada entrega debe identificar la secuencia que falla, probar la corrección con datos ficticios y distinguir las pruebas automatizadas de las realizadas en dispositivo. La publicación de la APK es independiente del despliegue de los servicios.

## Primera entrega

| Hallazgo | Cambio en código | Comprobación pendiente en Android |
| --- | --- | --- |
| F01 | Los ingresos y gastos pendientes conservan su clave. Con sesión válida, la app vuelve a intentar cada 20 segundos en primer plano mientras quedan envíos posibles. También se puede deslizar para actualizar o pulsar «Enviar ahora». | Cortar la conexión durante el envío y recuperarla sin salir. Comprobar un solo movimiento y el saldo del mes. |
| F02 | Cada titular tiene su propio envío y sus escrituras locales se ordenan. La cola se actualiza también ante rechazos. Descartar una anotación rechazada requiere confirmación. | Demorar la respuesta de A, entrar con B, volver a A y cancelar un descarte. |
| A01 | Grupos, Caja, ficha y Comprobantes identifican la copia local con fecha y hora. Las acciones de cobro esperan una lectura del servidor. | Abrir con y sin copia, activar modo avión, cambiar el saldo desde otra sesión y actualizar. |
| C01 | El teléfono conserva el intento por cuenta, grupo y socio antes del pago manual. «Comprobar registro» consulta el resultado sin reenviar el pago. | Perder la respuesta y cerrar la app. Volver a la ficha incluso con saldo cero. Verificar importe, historial y comprobante. Repetir con foto y con reparto familiar. |

### Recuperación del pago manual

La migración `1797915160725_mobile-payment-attempts` crea una tabla independiente. No modifica pagos anteriores. Aplicarla después del despliegue del servidor y antes de distribuir la app. Las versiones anteriores siguen funcionando sin enviar la nueva clave y carecen de esta protección adicional.

El pago y la comprobación compiten por la misma clave única del grupo. El pago reserva la clave y vincula el comprobante dentro de la misma transacción. Si la comprobación llega primero, cierra el intento sin pago y bloquea su llegada tardía. Una anulación conserva la clave. Un fallo al comprobar conserva la referencia local. La aplicación exige revisar de nuevo el saldo para iniciar otro pago. La protección se limita al mismo intento, no identifica dos pagos creados por separado en dispositivos distintos.

Las pruebas de integración en PostgreSQL cubren concurrencia, consulta repetida, socio incorrecto, llegada tardía, cambio de saldo y anulación. Las pruebas móviles verifican la cola y la coincidencia del importe en centavos. Falta realizar los recorridos en una instalación limpia y una actualización desde 0.7.0, anotando modelo, Android, red y compilación.

## Segunda etapa local · 22 de diciembre de 2026

Se verificaron tres recorridos en el emulador SOMA_Pixel7 con Android 15 (API 35), pantalla de 1080 × 2400 y cliente local de desarrollo 0.6.1 con el JavaScript actualizado por Metro. Los servicios y datos fueron simulados por conexión local. El panel web real de pagos se montó en una página de prueba. No se generó una APK ni se publicó en dev.

| Hallazgo | Resultado observado |
| --- | --- |
| G01 | Con dos grupos y permiso de gestión en uno, se retiró el permiso durante la consulta de una ficha y también con la app en segundo plano. Ante el rechazo del servidor o al revalidar el acceso, se cerró la gestión y se eliminaron las copias de Caja y ficha del grupo. Se conservó la consulta como socio. |
| C02 | Desde Caja y Comprobantes se abrió el segundo de dos comprobantes del mismo socio. El panel pidió la imagen de la referencia elegida. Si el comprobante ya estaba resuelto, se bloqueó el registro. Tanto Atrás de Android como la flecha superior devolvieron al administrador a Comprobantes. |
| C04 | Tras registrar un pago simulado de $10 desde la ficha, el saldo del ciclo pasó de $10 a $20. Al regresar se conservaron la búsqueda «Vera», el filtro «Ingresos» y el movimiento abierto. |

Pasaron 126 pruebas móviles y 615 de la web, la comprobación de tipos móvil, las exportaciones móvil para Android y web y la compilación de Next.js. El análisis estático de la web conserva 350 incidencias heredadas, sin incidencias nuevas.

Queda repetir con el servidor integrado y en teléfono físico, incluyendo el origen desde el aviso (S02), el regreso después de anular y el cambio de permisos durante operaciones web. Agrupar la publicación en dev cuando se complete un avance mayor.

## S02 · Del aviso al comprobante · Validación local

El aviso abre Pagos con el grupo y el identificador del envío. El servidor verifica la membresía, limita la consulta a los envíos de la cuenta y filtra por identificador antes de aplicar el límite de 30. El cliente comprueba la coincidencia incluso si un servidor anterior devuelve todo el historial. Si falta el envío, se indica que no está disponible. Al cerrar el detalle se recupera el listado habitual.

En Android 15 con el cliente local de desarrollo y servicios simulados se abrieron dos avisos de $40 del mismo grupo. El del 19 de diciembre mostró $25 de abono propio, incluida una multa de $1, y $5 sin asignar. Al retirar el envío y actualizar, se mostró el estado de indisponibilidad. Atrás volvió a Pagos. El aviso del 20 abrió el envío en revisión sin presentar el monto detectado como un pago.

Se ejecutó la consulta SQL por separado en PostgreSQL embebido (PGlite) con datos ficticios. Se comprobó el límite del historial, un envío anterior a los 31 más recientes, la exclusión de otro remitente, el reparto sin revelar cargos de familiares y la revocación de membresía. Falta repetir con los servicios integrados y un dispositivo físico. Sin migraciones ni cambios en los registros financieros.

## C03 · Pagos familiares y anulaciones · 22 de diciembre de 2026

Las tres revisiones comparten el desglose por concepto. Los pagos familiares muestran el remitente, el reparto y los saldos estimados. Los pagos con ahorro de cuota del grupo y las anulaciones comprueban que el detalle corresponda al total antes de habilitar la confirmación. Las cuotas de préstamo combinadas se mantienen como tales.

- En Android con API simulada se revisó un comprobante de $11. Quedó $1 sin asignar hasta elegir al familiar. Se mostraron $9 de capital y $1 de multa para la remitente, y $0,90 de intereses y $0,10 de multa para el familiar. Cerrar conservó ambos comprobantes y no envió el pago.
- En PostgreSQL local pasaron las 12 pruebas de mobile-family-db, mobile-payment-db y pay-with-savings-db. Pasaron también 134 pruebas móviles y 616 web, la comprobación de tipos, el lint móvil, la exportación web de Expo y la compilación de Next.js.

## G02–G04 · Administración y reportes · 22 de diciembre de 2026

- G02. Ambos roles construyen las pestañas y el retorno interno con las mismas funciones. Volver desde una ficha lleva a Miembros. Un pago o una revisión vuelven a Caja, salvo el pago abierto desde Comprobantes globales. En el emulador el socio tenía dos grupos y solo vio Administrar en el autorizado.
- G03. Reportes usa el detalle de financiación de Movimientos y comprueba que los aportes concilien con los totales. El servidor incluye el estado de archivo en la consulta existente, sin migración. Una actividad archivada de $10 con $7 recuperados mostró $3 de pérdida en la operación y en el fondo. El resumen de actividades indica que abarca todo el ciclo.
- G04. Android rechazaba la URL blob aunque la petición terminara correctamente. La web entrega el PDF administrativo a la app compatible tras descargarlo con la sesión existente. El usuario elige guardar o compartir. El límite de esta vía es 6 MiB por archivo. En el emulador se usó el código de descarga web con un servidor simulado. Se guardó una copia por rol, ambas idénticas al original. Se abrieron los documentos desde Archivos y el selector de compartir, sin enviar el PDF.
- Pasaron 1.386 pruebas de backend, 617 web y 136 móviles, las compilaciones de backend y web, la comprobación de tipos, el lint móvil y la exportación web de Expo.

## G01, C02 y C04 · Integración local · 22 de diciembre de 2026

- G01. Con PostgreSQL y los permisos reales de los métodos del controlador, se verificaron dos grupos y la revocación entre la consulta de una ficha y el registro. En el emulador un 403 simulado al abrir financiadores cerró la gestión y retiró los archivos de Caja del grupo.
- C02. Se reprodujo un pago individual por $12,35 aceptado después de cambiar la lectura a $12,36. Ahora la transacción vuelve a leer el comprobante bajo bloqueo y comprueba importe, referencia y banco. Una discrepancia entre lecturas sigue admitiendo revisión manual individual. Se verificó que dos comprobantes de igual importe conservan su identidad y que el segundo no puede aplicarse dos veces.
- C04. PostgreSQL confirmó el saldo y los asientos antes del pago y tras anularlo, con una sola anulación adicional. En el emulador, tras anular $10 con una API simulada, se repitieron las consultas de Caja y Movimientos. Se conservaron «Vera» e «Ingresos», se indicó que la fila desapareció y el saldo volvió a $0. La prueba sin red comprobó que la copia previa no reaparece.
- Pasaron 23 pruebas de integración en cuatro suites, 1.386 unitarias del backend, 137 móviles, la compilación del backend, la comprobación de tipos y el lint móvil y la exportación web de Expo. No se ejecutó un recorrido completo desde Android hasta PostgreSQL.

## Siguientes entregas

1. **Permisos y continuidad.** Repetir G01, C02, C04 y S02 desde Android con la API y la web conectadas al mismo servidor de pruebas. En C03 repetir en Android con los servicios integrados el pago familiar, el pago con ahorro de cuota y la anulación completa. En G02–G04 repetir con servicios integrados y teléfono físico. Verificar permisos de configuración, cambios de rol y valores del estado de cuenta frente a Reportes.
2. **Uso diario.** En F03–F06 comprobar fechas, transferencias, planes y origen de los saldos. En S01, S03 y S04 revisar vencimientos, simulaciones e historial. En T01–T02 y A03–A04 comprobar acceso, actualización, navegación y consultas heredadas. Conservar el cálculo anual aprobado.
3. **Rendimiento y accesibilidad.** Medir R01 antes de modificar la precarga de A02. Para R02–R04 comparar 30 aperturas frías y calientes por pantalla en dos teléfonos, con p50 y p95, bytes, llamadas, memoria y cuadros lentos. Probar 100 y 1.000 socios y 10.000 movimientos. Verificar resultados por identificador, TalkBack, letra al 200 %, teclado y Atrás.
