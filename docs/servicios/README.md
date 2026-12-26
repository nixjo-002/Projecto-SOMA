# Servicios de SOMA

## Resumen financiero

En **Administración → Servicios** se abre el [resumen financiero](resumen.png), también disponible en [pantallas pequeñas](resumen-movil.png). El mes inicial corresponde a Ecuador continental. Selecciona otro mes con ingresos para consultar el desglose.

- El total incluye las liquidaciones vigentes por fecha de entrega y los pagos individuales por fecha de registro. Una renovación anticipada entra completa al registrarse. La cuenta personal receptora se consulta en el detalle de cada liquidación. El total reúne todas las cuentas destinatarias.
- Una reversión retira el ingreso del mes original. Si se vuelve a liquidar, se muestra en la nueva fecha de entrega. Los pagos tardíos de los socios reducen los anticipos abiertos.
- La sección de estado actual siempre corresponde a hoy, incluso cuando se consulta un mes anterior. Las suscripciones se cuentan por persona y servicio según el último movimiento. Una suscripción vencida no implica una deuda.
- Pulsa una liquidación para abrir el grupo o un vencimiento para gestionar la cuenta. La vista es informativa y no genera movimientos.

La prueba visual de abril usa un corte de $0,85 y dos cobros individuales simulados de $7,50 y $2,50. El total es $10,85. Los anticipos pendientes de $1,35 incluyen $0,50 de marzo.

## Gestionar servicios

En **Administración → Servicios → Gestionar servicios**, el administrador principal elige un plan y busca al grupo o a la persona. Para los planes individuales, la frecuencia inicial es mensual. **Editar tarifa** permite fijar el precio del periodo en dólares y una duración de 1 a 36 meses. Los cambios se aplican a próximos cobros y conservan las tarifas de periodos ya pagados.

| Plan | Precio inicial | Cobertura |
| --- | ---: | --- |
| Administración de grupos | Según el grupo | Se liquidan los cargos de gestión emitidos y vencidos. |
| Finanzas personales | $2,50 | Un perfil por persona. Los perfiles nuevos comienzan en cero y se conservan los saldos anteriores. |
| Mi negocio | $3,75 | Gestión y biblioteca multimedia. |
| Mi negocio con web | $7,50 | Gestión y catálogo público si la funcionalidad está habilitada y el propietario publica su página. |

## Administración de grupos

Elige el grupo y el ciclo en el [panel de Servicios](panel.png). La tarifa se configura en el grupo. El [panel de corte en móvil](corte.png) y la vista de caja comparten el mismo módulo de [pago de gestión](../pago-de-gestion.md). El interruptor habilita la liquidación automática hacia la cuenta personal seleccionada. No cambia los permisos de los administradores delegados.

El corte respeta el importe de cada cargo, aunque cambie la tarifa. En la prueba local, dos cargos de $0,50 y $0,85 sumaron $1,35, con una tarifa actual de $1,25. Los pagos tardíos liberan los anticipos y no generan un nuevo ingreso. No registres el corte como una suscripción individual.

## Registro de cobros individuales

1. Verifica que recibiste el dinero y revisa el importe. Usa una referencia única, por ejemplo el número de recibo de caja.
2. Confirma **Registrar cobro y activar**. Revisa la fecha de renovación y el historial.
3. Para renovar, registra otro pago. Se conserva el tiempo pagado. Las renovaciones anticipadas empiezan al finalizar la vigencia anterior. Para cambiar entre los dos planes de negocio espera al vencimiento.
4. **Suspender** y **Reactivar** mantienen el vencimiento. El acceso vence al comenzar la fecha de renovación en Ecuador continental. La renovación de una cuenta suspendida reactiva el acceso.

## Alcance de la prueba local

- El primer cobro incorpora cada combinación de cuenta y servicio al control de suscripciones. Sin registros se conserva el acceso previo, incluso para cuentas nuevas.
- El registro manual documenta dinero recibido. Los servicios individuales se registran por separado de la gestión de grupos.
- La migración local es `1798331100000_service-subscriptions.ts`. El catálogo mantiene la condición de entorno `SOMA_LOCAL_CATALOG`. Las capturas se hicieron con una sesión simulada, el panel web, un adaptador local del servicio y datos ficticios en PostgreSQL. Se probaron los permisos por separado.
