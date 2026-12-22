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

## Siguientes entregas

1. **Permisos y continuidad.** Priorizar G01 con dos grupos, revocación y regreso seguro desde el detalle. En S02, C02 y C04 seguir el mismo comprobante desde el aviso hasta Caja y volver al origen. En C03 verificar el reparto por vínculo vigente, ambigüedad, ahorro y anulación. En G02–G04 probar reportes, actividades y PDF por rol.
2. **Uso diario.** En F03–F06 comprobar fechas, transferencias, planes y origen de los saldos. En S01, S03 y S04 revisar vencimientos, simulaciones e historial. En T01–T02 y A03–A04 comprobar acceso, actualización, navegación y consultas heredadas. Conservar el cálculo anual aprobado.
3. **Rendimiento y accesibilidad.** Medir R01 antes de modificar la precarga de A02. Para R02–R04 comparar 30 aperturas frías y calientes por pantalla en dos teléfonos, con p50 y p95, bytes, llamadas, memoria y cuadros lentos. Probar 100 y 1.000 socios y 10.000 movimientos. Verificar resultados por identificador, TalkBack, letra al 200 %, teclado y Atrás.
