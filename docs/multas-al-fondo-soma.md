# Multas al Fondo SOMA

Decisión del usuario (16 dic 2026): cada grupo elige a dónde va el dinero de sus multas.

## La opción

Configuración del grupo → **Multas** → «Multas al Fondo SOMA» (`modules_config.finesToSomaFund
{enabled}`, `GET/PUT /charges/group/:groupId/soma-fines`, guardado con `soma.actor_id` para la
auditoría; el guardado general de módulos la conserva). Nace apagada: las multas se quedan en la
caja del grupo, como siempre. A los socios no se les avisa nada.

## Qué cuenta como multa

Todo lo cobrado de multa en el grupo, en el día en que se cobró:

- la multa dentro de un pago: `voucher_allocations.fine_amount` (fecha del comprobante);
- la multa pagada con ahorro: `internal_transfers.fine_amount` (fecha del traspaso);
- un cargo de multa congelada (`type = 'fine'`, Panel de Suspensión): su monto pagado entero.

No se guarda nada aparte: `capital/soma-fines.ts` (`SOMA_FINES_ROWS_SQL`) lo recalcula del libro.
Por eso encenderla cuenta **todas las multas del ciclo**, también las de antes (decisión del
usuario), apagarla las devuelve a la caja y borrar un comprobante saca su multa.

## Sale de la caja del grupo

Encendida, las multas dejan de ser dinero del grupo: no se prestan ni entran al cierre. Las restan:

- `loadGroupCash` (`somaFines`): liquidez para prestar, Fondo SOMA de las bolsas de capital,
  sugerencias de préstamo;
- `getMonthlyMetrics`: `physicalCash` y `somaFinesAllTime`/`somaFinesMonthly`, que la tarjeta
  «Capital disponible» resta mes a mes;
- el estado de cuenta de la caja: la multa que vino en un pago va **pegada debajo de ese pago**
  («Multa al Fondo SOMA · Multa de <socio>», una por comprobante, `parentId` = el pago); la que se
  pagó con el ahorro del socio va sola («Multa de <socio> pagada con su ahorro», una por acción).
  El filtro «Gestión y SOMA» trae el pago con su multa. `test/soma-fines-db.e2e-spec.ts` comprueba
  que cada mes cierra igual que la tarjeta.

En un grupo con bolsas de capital las multas ya eran del Fondo SOMA del grupo (efectivo − bolsas
libres); con la opción salen también de ahí y se ven en la gestión personal.

## Gestión personal

Antes de activar esta versión, configurar en el servidor `SOMA_FUND_OWNER_USER_ID`
con el UUID verificado del único titular del fondo en ese entorno. La autorización
se evalúa sobre el perfil consultado. El nombre, el rol del operador y la
administración de una caja no conceden acceso. Sin configuración, ningún perfil
muestra ni suma el fondo y queda excluido de la base de interés administrado.
Verificar el saldo del titular antes de reanudar el cálculo diario de intereses.

Para los demás titulares, las multas transferidas se restan como salidas de
la caja en el estado bancario. La vista personal exige el vínculo y la
administración vigente del grupo. No reasigna fondos ni modifica los registros
de custodia al consultar otra cuenta.

El total bajo gestión del administrador se separa en **Dinero propio**, **Grupos gestionados**
(caja de los grupos vinculados, ya sin multas) y **Fondos de SOMA**. Al quitar un grupo
se retira su caja. Los abonos al fondo permanecen en la cuenta receptora. Los pagos
de gestión ya recibidos permanecen en las transacciones personales. La proyección y la
base de interés, cuando incluye capital administrado, usan el mismo reparto.

La migración `1798333800000_personal-soma-custody` crea el registro de destinatarios.
Al desvincular, la misma sentencia guarda el destinatario de cada multa activa por
grupo e identificador de origen. La primera asignación prevalece. El importe sigue
saliendo del libro original y respeta anulaciones y la configuración del fondo.
Reasignar la caja a otra cuenta no transfiere los fondos anteriores. Sin la caja,
el estado de cuenta muestra el abono al fondo en su fecha original.

Las desvinculaciones anteriores a la migración requieren verificar el destinatario y
los movimientos de origen antes de asociarlos. El rol de administrador por sí solo
no acredita la recepción. La migración no asigna fondos históricos automáticamente.

La pestaña **Fondos de SOMA** (exclusiva del titular autorizado, también se abre tocando el
monto en el resumen) es su estado de cuenta: el saldo del fondo en el tiempo, de dónde vino
(multa de cuota, de agasajo, de préstamo, fijada al suspender; cuánto se pagó con ahorro) y cada
multa como un ingreso, por mes, con el socio (nombre completo), el grupo y el saldo que dejó.
Viene en `soma_fund_movements` del panel personal (`listSomaFineMovements`), ordenado y acumulado
en centavos en el backend. No son movimientos personales: no cambian el dinero propio.

### Pasar fondos a la cuenta bancaria personal

En **Mis finanzas → Fondos de SOMA**, el titular puede elegir **Pasar a mi cuenta bancaria**
con el saldo actualizado y conexión al servidor local. Cada grupo comienza con todo su saldo
disponible. Toca un importe para reemplazarlo o escribe 0 para excluir ese grupo. El recuadro
**Total a retirar** suma los importes y muestra el único ingreso que se registrará al confirmar.

El origen depende del saldo que cada grupo mantiene en el fondo, incluidas las multas
conservadas en custodia. Un retiro en enero de 2027 puede combinar fondos de los grupos
2026 y 2027. La fecha determina el mes del ingreso. Cada grupo aporta el importe elegido.

El filtro **Retiros** muestra los retiros vigentes del más reciente al más antiguo.
Cada fila desglosa los grupos y conserva el saldo global del fondo tras ese movimiento. El subtotal del mes
incluye solo salidas al banco. **Todos** vuelve a mostrar también las multas.

Por ejemplo, al pasar $5, el fondo del grupo baja $5 y el saldo bancario personal sube $5.
El total bajo gestión se mantiene. El ingreso queda en los movimientos personales y su
anulación devuelve cada importe a su grupo de origen. La operación no inicia una transferencia
en una entidad bancaria ni cambia las multas cobradas.

La API requiere las migraciones `1798334000000_personal-fund-income.ts` y
`1798334100000_personal-fund-parts.ts`. La segunda añade el desglose a los ingresos anteriores. El servidor
valida el saldo del grupo y el saldo global, incluso para fondos conservados en custodia
tras desvincular un grupo. Cada reintento de la misma solicitud conserva su identificador.

## «Movimientos»: toda la cuenta del banco

Con grupos vinculados, «Movimientos» es el estado de cuenta de **toda la cuenta del banco**, como
lo ve el banco (decisión del usuario, 2026-12-16): los movimientos propios y cada entrada y salida
de la caja de cada grupo vinculado (pagos de los socios con su nombre completo, préstamos, salidas,
gestión, cierre), con la etiqueta del grupo y el saldo de la cuenta que dejó (dinero propio + caja
de los grupos + Fondos de SOMA = el «Total bajo gestión»). En la web, debajo de cada pago va su multa: «De este
pago, $X de multa → Fondos de SOMA». Esa multa es un traspaso dentro de la misma cuenta: se ve, pero
no mueve el saldo ni cuenta como entrada o salida. El filtro «Grupos» deja solo lo de los grupos.

Lo arma el backend (`personal-management/account-statement.ts`, puro, en centavos) con los
movimientos personales y `CashStatementService.allEntries` de cada grupo (toda su historia, la
multa pegada a su pago), y llega en `account_statement` del panel (`null` sin grupos vinculados:
entonces el estado de cuenta personal ya es el de la cuenta). El **Resumen** usa lo mismo: «Últimos
movimientos» lista los de toda la cuenta (pagos de los grupos incluidos) con el saldo real de la
cuenta, y la gráfica del saldo es la de toda la cuenta de los últimos seis meses
(`account_statement.history`), no solo la del dinero propio.
