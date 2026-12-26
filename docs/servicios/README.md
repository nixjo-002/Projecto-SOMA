# Servicios de SOMA

En **Administración → Servicios**, el administrador principal elige un plan y busca al grupo o a la persona. La frecuencia inicial es mensual. **Editar tarifa** permite fijar el precio del periodo en dólares y una duración de 1 a 36 meses. Los cambios se aplican a próximos cobros y conservan las tarifas de periodos ya pagados.

| Plan | Precio inicial | Cobertura |
| --- | ---: | --- |
| Administración de grupos | $0,50 por miembro | Un cobro por grupo. Se cuentan las membresías activas y se excluye la cuenta SOMA. |
| Finanzas personales | $2,50 | Un perfil por persona. Los perfiles nuevos comienzan en cero y se conservan los saldos anteriores. |
| Mi negocio | $3,75 | Gestión y biblioteca multimedia. |
| Mi negocio con web | $7,50 | Gestión y catálogo público si la funcionalidad está habilitada y el propietario publica su página. |

## Registro de cobros

1. Verifica que recibiste el dinero y revisa el importe. Usa una referencia única, por ejemplo el número de recibo de caja.
2. Confirma **Registrar cobro y activar**. El [panel](panel.png) muestra la fecha de renovación y el historial. La [confirmación en móvil](confirmacion.png) muestra el periodo y el comprobante.
3. Para renovar, registra otro pago. Se conserva el tiempo pagado. Las renovaciones anticipadas empiezan al finalizar la vigencia anterior. Para cambiar entre los dos planes de negocio espera al vencimiento.
4. **Suspender** y **Reactivar** mantienen el vencimiento. El acceso vence al comenzar la fecha de renovación en Ecuador continental. La renovación de una cuenta suspendida reactiva el acceso.

## Alcance de la prueba local

- El primer cobro incorpora cada combinación de cuenta y servicio al control de suscripciones. Sin registros se conserva el acceso previo, incluso para cuentas nuevas. En grupos se controla la administración delegada. Los socios conservan el acceso a sus datos y el administrador principal conserva sus facultades.
- El registro manual documenta dinero recibido. No genera débitos ni movimientos de ahorro, ni liquida o concilia automáticamente los cargos de gestión existentes. Antes de registrar un comprobante verifica si ya se liquidó por el circuito de gestión del grupo.
- La migración local es `1798331100000_service-subscriptions.ts`. El catálogo mantiene la condición de entorno `SOMA_LOCAL_CATALOG`. Las capturas se hicieron con una sesión simulada, el panel web, un adaptador local del servicio y datos ficticios en PostgreSQL. Se probaron los permisos por separado.
