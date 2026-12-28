# Auditoría de la arquitectura multitenant de Mi Negocio

**Corte local del 27 de diciembre de 2026.** Revisión `b9625059`. Se inspeccionaron migraciones, contratos, permisos, aplicación móvil, catálogo y servicios. Las pruebas usaron PostgreSQL 15.20 aislado, con datos sintéticos. No se accedió a datos de producción.

## Dictamen

SOMA ya aloja varios negocios en las mismas tablas y separa sus operaciones mediante un identificador de negocio. Hoy cada negocio tiene un titular y la base permite como máximo un negocio por titular. El identificador personal cumple simultáneamente las funciones de acceso, elección implícita de tienda y titular de la suscripción.

**Antes de permitir una segunda tienda, separar quién actúa, en qué negocio opera y quién paga el servicio.** La primera entrega recomendada es resolver el negocio y los permisos en el servidor conservando una sola tienda visible por cuenta. Así se puede comprobar la compatibilidad antes de cambiar facturación o abrir invitaciones.

La [adaptación por actividad](auditoria-adaptabilidad.md) se puede diseñar en paralelo. Una tienda puede elaborar y revender con el mismo inventario, caja y personal. Las actividades configuran la interfaz y la forma de operar cada artículo. No crean tiendas adicionales ni otorgan permisos.

## Qué se verificó

| Área | Evidencia local | Consecuencia |
|---|---|---|
| Propiedad | [Migración inicial](../../backend/migrations/1798242605946_businesses.ts) y restricciones actuales de PostgreSQL. El campo `owner_id` es obligatorio, único y referencia a usuarios con borrado en cascada. | Una cuenta puede tener cero o un negocio. El borrado físico del titular puede afectar al negocio si la operación llega a ejecutarse. |
| Separación de registros | [Inventario reproducible](inventario-multitenant.sql) sobre 130 migraciones. Hay 22 tablas, incluida la raíz. Las 21 dependientes requieren `business_id`. En 20 la clave primaria empieza con ese campo. La excepción es la dirección pública, donde el identificador legible es global. | Conservar las claves compuestas y la unicidad de direcciones. Una relación válida en la base no acredita que el usuario tenga permiso para leerla. |
| Integridad | De 40 claves foráneas, 39 empiezan por `business_id` y 21 son compuestas. La restante enlaza al titular. Ninguna de las 22 tablas tiene RLS activo. | La separación de lecturas depende del servidor y sus consultas. El recuento no demuestra una fuga ni certifica aislamiento completo. Las referencias guardadas dentro de JSON también requieren validación. |
| Acceso privado | [Gateway](../../frontend/src/lib/mobileGateway.ts), [guardias globales](../../backend/src/app.module.ts), [controladores](../../backend/src/businesses/businesses.controller.ts) y [bloqueo](../../backend/src/businesses/lock-business.ts). Las cinco clases privadas usan el rol de usuario y la ruta `businesses/me`. El bloqueo localiza la tienda por titular. | No existe un contexto de empleado con permisos propios. El rol administrador de SOMA está separado de la operación del negocio. |
| Lecturas y escrituras | [BusinessesService](../../backend/src/businesses/businesses.service.ts) consulta resumen y costos por propietario. [Identidad visual](../../backend/src/businesses/panel-identity.ts) también usa el propietario. Otras operaciones se serializan con el bloqueo del negocio. | Cambiar únicamente el bloqueo dejaría rutas sin adaptar. Sustituir la unicidad del dueño antes de estas consultas puede volver ambiguas las lecturas y afectar actualizaciones. |
| Cobro y navegación | [Suscripciones](../../backend/src/subscriptions/subscriptions.service.ts) selecciona la cuenta individual, calcula acceso y devuelve nombre, identidad y entregas para una tienda. [Renovación](../../backend/migrations/1798331200000_service-renewals.ts) referencia al usuario y limita renovaciones abiertas por titular y servicio. | La cuota actual no distingue dos tiendas de la misma persona. Un empleado tampoco debería pagar el plan del dueño para poder trabajar. |
| APK | [Pantalla principal del negocio](../../mobile/src/app/socio/negocio.tsx) carga un único taller por sesión. [API móvil](../../mobile/src/api.ts) usa el token de la persona. [Navegación](../../mobile/src/business/navigation.ts) filtra herramientas por prestaciones. | Al cambiar de tienda se deberá invalidar la información en pantalla, incluidas respuestas tardías, páginas de historial, borradores y vistas previas. |
| Archivos | [Biblioteca y fotos](../../backend/src/businesses/catalog.service.ts), [identidad](../../backend/src/businesses/panel-identity.ts) y [proxy de fotos](../../frontend/src/app/api/catalogo/%5Bcode%5D/%5Bproduct%5D/route.ts). Las consultas revisadas vinculan imágenes al negocio. El proxy de fotos devuelve caché privada y sin almacenamiento. | Mantener separados archivos internos, material publicado y comprobantes. Falta validar revocación durante una descarga y limpieza de archivos temporales en el dispositivo. |
| Página pública | [Control de plan](../../backend/src/subscriptions/subscription.guard.ts), [catálogo](../../backend/src/businesses/catalog.service.ts) y [carritos](../../backend/src/businesses/cart.ts). La tienda pública se resuelve por código o dirección. El seguimiento consulta código y referencia privada del pedido. | La visita pública no necesita pertenecer a la tienda. Debe tener un contrato de lectura diferente del panel privado. |

## Decisiones prioritarias

### 1. Continuidad del negocio cuando cambia el titular

La [gestión de bajas](../../backend/src/profile/account-deletion.service.ts) contempla cierre y borrado físico. También hay operaciones administrativas de borrado en [AuthService](../../backend/src/auth/auth.service.ts). No se encontró una transferencia empresarial explícita en los recorridos revisados. Un cierre lógico no equivale a un borrado físico. Otras restricciones pueden impedir este último. No se ensayó una baja real.

Antes de admitir empleados, definir qué ocurre con pedidos abiertos, deudas, comprobantes y acceso a la página. Recomiendo impedir el borrado físico de titulares con negocios pendientes de resolución. Transferir requiere aceptación del sucesor, confirmación del titular, registro de ambos y decisión sobre la facturación. La operación debe conservar el identificador del negocio y su historial. Suspender acceso y eliminar información deben seguir siendo acciones independientes.

### 2. Suscripciones y continuidad de pedidos

El [control de suscripción](../../backend/src/subscriptions/subscription.guard.ts) y el [resumen de acceso](../../backend/src/subscriptions/subscriptions.service.ts) no responden a la misma pregunta. Uno autoriza operaciones. El otro decide qué módulos presentar.

| Estado actual | Comportamiento observado en el código |
|---|---|
| Sin eventos, `legacy` | El resumen muestra Mi Negocio si ya existe una tienda. La guardia mantiene compatibilidad con gestión y web. Otras condiciones de publicación siguen aplicando. No equivale a un pago comprobado. |
| Gestión, `business` | Permite gestión y biblioteca. Restringe catálogo, estadísticas y revisión de campañas web. |
| Con web, `web` | La página requiere también la función local habilitada y el catálogo activo para recibir compras. |
| Pausa o fin de vigencia incluida la gracia, `off` | Se deniega la gestión cubierta por la guardia y se restringe el catálogo público. |

**Caso que requiere una política de producto.** Al pasar de web a gestión, la APK oculta la pestaña de catálogo y su bandeja. El control de plan público también alcanza el seguimiento. Una solicitud existente puede quedar sin su recorrido habitual aunque los datos sigan guardados. Es una conclusión de lectura del código. Falta una prueba integral de transición con un pedido abierto.

Recomiendo separar recibir nuevas ventas de resolver las anteriores. En una bajada al plan básico, mantener la atención de solicitudes previas dentro de Ventas y definir un plazo de seguimiento privado. Para suspensión total, definir expresamente el acceso de continuidad con el administrador. Estas políticas aún no están implementadas.

La unidad comercial recomendada es el negocio. El pagador puede ser una persona distinta y puede pagar varios negocios. Conservar los planes y periodos configurables, referencias, cortesías, renovaciones y eventos originales. Asociar el acceso vigente de cada titular a su única tienda existente solo cuando la relación sea inequívoca. Dejar pendientes los pagos anteriores a la creación de una tienda hasta su asignación explícita, sin concederlos automáticamente a todas las tiendas futuras. Mantener independientes finanzas personales y cobros de grupos.

### 3. Permisos por negocio

El servidor debe obtener la identidad de la sesión y comprobar pertenencia activa, permiso para la operación, prestación contratada y pertenencia del recurso al mismo negocio. Validar también al confirmar operaciones sensibles. Conservar el bloqueo transaccional por negocio. En una sesión con varias tiendas, la selección de la APK expresa dónde quiere actuar la persona. Por sí sola no autoriza nada.

Matriz inicial propuesta para validar con el propietario. Las capacidades se pueden combinar en negocios pequeños.

| Capacidad | Titular | Encargado | Ventas | Operación | Administración SOMA |
|---|---|---|---|---|---|
| Suscripción y pagador | Gestiona su plan | — | — | — | Gestiona tarifas y cobros |
| Titularidad y accesos | Sí | — | — | — | Soporte con autorización específica |
| Clientes, pedidos y cobros | Sí | Sí | Sí | Solo tareas asignadas | — |
| Compras, costos y existencias | Sí | Sí | Consulta disponibilidad | Registra movimientos autorizados | — |
| Caja completa, márgenes y exportaciones | Sí | Según delegación | — | — | — |
| Identidad y publicación | Sí | Según delegación | — | — | — |

Los datos restringidos deben omitirse de la respuesta de la API. El resumen actual reúne caja, pedidos, costos y contactos y tendría que dividirse o filtrarse. Registrar negocio, actor, acción, recurso, fecha y resultado en cambios de acceso, titularidad, pagos, devoluciones y publicación. Evitar guardar comprobantes y datos de contacto completos en la bitácora.

## Secuencia de implementación y condiciones para avanzar

1. **Compatibilidad.** Añadir membresías y un contexto de negocio en el servidor. Crear la pertenencia del titular existente de forma repetible. Mantener la ruta actual para una única tienda válida. Verificar coincidencia de IDs y saldos antes y después. No retirar todavía la unicidad del titular.
2. **Permisos.** Migrar lecturas, escrituras, resúmenes, fotos y trabajos diferidos. Probar dos negocios con los mismos nombres de producto y secuencias. Verificar que cada rol recibe solo sus datos. Revocar una membresía durante una sesión y comprobar la denegación antes de confirmar.
3. **Planes.** Asociar la cobertura al negocio y separar el pagador. Comparar el resultado nuevo con el actual para cada tienda. Probar alta previa al primer negocio, pago repetido, gracia, pausa, reactivación y degradación con pedidos pendientes. Conciliar importes y referencias sin reescribir eventos.
4. **APK.** Mostrar selector solo con varias tiendas. Mantener nombre e identidad visibles. Cambiar de tienda con confirmación si hay borradores. Probar respuestas tardías, cambio de cuenta, cierre de sesión y archivos temporales. Mantener una ruta directa para quien solo administra una tienda.
5. **Apertura gradual.** Habilitar invitaciones y después múltiples tiendas por persona cuando ya no existan consultas que presupongan una sola. Validar transferencia y baja del titular. Para revertir la función, retirar las altas nuevas conservando membresías, tiendas y transacciones. Una vez que haya dueños con varias tiendas, no volver a elegir la primera implícitamente.

Como defensa adicional, evaluar RLS en una copia de pruebas con un rol de aplicación sin privilegios de propietario y contexto limitado a la transacción. Verificar el comportamiento de conexiones reutilizadas, tareas internas y catálogo público antes de adoptar esa medida. Referencias de diseño consultadas en la [documentación de PostgreSQL 15](https://www.postgresql.org/docs/15/ddl-rowsecurity.html) y la [guía multitenant de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html).

## Validación y límites

- Se aplicaron 130 migraciones desde cero en una instancia desechable por socket local. Se ejecutó el [inventario SQL](inventario-multitenant.sql) de solo lectura.
- Pasaron 21 pruebas en siete suites de negocio y suscripciones con PostgreSQL. Cubren, entre otros aspectos, separación de proveedores, inventario, caja, catálogo, concurrencia y vigencias. Invocan servicios directamente y no acreditan toda la cadena HTTP.
- Pasó una prueba unitaria de la guardia con varios escenarios y 143 pruebas del gateway móvil. Estas últimas incluyen otros módulos de SOMA.
- No se verificaron producción, bajas efectivas, roles de empleados, transferencia, dos tiendas por un mismo propietario ni dispositivos físicos. Las pruebas actuales no certifican aislamiento integral. La auditoría no modifica datos empresariales, permisos, tarifas ni código de ejecución.

Para reproducir las pruebas, usar una base local desechable ya migrada y configurar `TEST_DATABASE_URL` exclusivamente para esa instancia. Ejecutar el inventario sobre esa misma base.

```bash
(cd backend && npm run test:e2e -- --runInBand 'business|subscriptions')
(cd backend && npm test -- --runInBand subscription.guard.spec.ts)
(cd frontend && npm test -- mobileGateway.test.ts)
```

## Primera etapa implementada en local tras la auditoría

La migración `1798332200000_business-memberships.ts` crea una membresía por cada titular existente. PostgreSQL también la crea al registrar un negocio desde cualquiera de las dos versiones del servidor. Una restricción comprueba al confirmar la transacción que el negocio conserve la membresía de su titular. Siguen vigentes el límite de un negocio por titular y la eliminación en cascada al borrar su cuenta.

El servidor comprueba que la membresía coincida con el titular autenticado. Las operaciones que ya bloqueaban el negocio ahora bloquean también su membresía. El resumen, los proveedores, los costos, la identidad del panel, las estadísticas y la consulta de suscripciones usan el mismo criterio. La APK conserva su contrato y el control del plan sigue siendo independiente. Quedan pendientes los permisos de empleados, la transferencia de titularidad, el pagador por negocio y el selector de tiendas.

**Orden de actualización local.** Aplicar la migración antes de iniciar el servidor actualizado. Para revertir, volver primero al servidor anterior y luego deshacer esta migración. La reversión se detiene si encuentra membresías adicionales.

**Verificación local.** Se aplicó, revirtió y reaplicó la migración en PostgreSQL con dos negocios de prueba. Se conservaron sus identificadores, datos y precios. El inventario pasó a 23 tablas, 22 con negocio obligatorio. Pasaron 26 pruebas en ocho suites de negocio y suscripciones, incluidas las altas simultáneas, la reversión de un alta y la separación de costos. Las pruebas se ejecutaron sobre servicios y base de datos. Falta verificar el recorrido HTTP y la APK en un dispositivo.

## Segunda etapa local · Perfiles y agendas de equipo

La migración `1798332300000_business-team.ts` permite pertenecer a otros negocios como empleado. Mantiene un solo negocio propio por titular y exige que la membresía del titular conserve el rol `owner`. La reversión se bloquea si quedan empleados. La eliminación de la cuenta del titular sigue afectando a su negocio.

Las rutas nuevas bajo `businesses/workspaces` devuelven los negocios disponibles para la cuenta autenticada. Cada consulta a un negocio concreto comprueba su membresía y la cobertura del titular de ese negocio. La agenda comercial muestra el cliente y los pedidos abiertos hasta su entrega. Producción muestra horarios y cantidades de pedidos confirmados o en preparación. Ambas omiten teléfonos, notas, costos y cobros.

| Perfil | Consultar pedidos | Consultar producción | Consultar y modificar el equipo |
|---|---|---|---|
| Titular | Sí | Sí | Sí |
| Administrador | Sí | Sí | No |
| Vendedor | Sí | No | No |
| Operador | No | Sí | No |

El titular puede cambiar el perfil de un empleado o retirar su acceso con la revisión que recibió al consultar el equipo. Si otra petición ya cambió ese acceso, el servidor devuelve 409 y la interfaz deberá volver a consultar el equipo. El servidor bloquea la membresía durante la lectura. Una operación en curso puede finalizar antes de la revocación. La siguiente petición vuelve a comprobar el permiso.

Las pruebas HTTP usan identidad simulada, guardia de roles y PostgreSQL local. Cubren dos negocios con el mismo nombre y código de pedido, cambios concurrentes, revocación, pausa del servicio y protección del titular. Las rutas de titular en `businesses/me` siguen separadas. Quedan pendientes invitaciones, integración móvil, acciones operativas de empleados y registro histórico de cambios de acceso.

## Tercera etapa local · Invitaciones y Mi equipo

En **Mi negocio → Menú → Mi equipo**, el titular consulta quién tiene acceso y quién aún debe aceptar. Para invitar, escribe el correo de una cuenta SOMA activa, elige un perfil y revisa el permiso antes de confirmar. La invitación aparece en **Inicio → Mis equipos** de la otra persona al abrir o actualizar Inicio. No se envían correos ni mensajes externos. Se puede participar sin tener un negocio propio.

La invitación queda vinculada al identificador de la cuenta encontrada. Se exige una coincidencia única entre cuentas activas independientes. El titular puede cancelar el envío pendiente. Al aceptar, la misma transacción consume la invitación y crea la membresía. Rechazarla la elimina. Al pasar siete días, deja de aparecer y se puede enviar una nueva con otro identificador. La pausa del servicio oculta temporalmente el acceso y las invitaciones sin extender su vencimiento.

Cada colaborador ve el nombre del negocio, el titular y su perfil. Al abrir el negocio consulta sus agendas autorizadas. El administrador puede cambiar entre pedidos y preparación. Estas vistas son de consulta, no se guardan para uso sin conexión y se vuelven a consultar al abrirlas. La revocación se comprueba en la siguiente solicitud. Una agenda ya abierta no recibe cambios en tiempo real.

Aplicar `1798332400000_business-invitations.ts` después de las dos migraciones anteriores y antes de actualizar el servidor, la pasarela móvil y la app. La reversión se detiene si quedan invitaciones vigentes. Las membresías ya aceptadas se conservan en `business_memberships`. Las pruebas HTTP locales usan identidad simulada. Sigue pendiente validar el flujo completo con dos sesiones reales y un teléfono.
