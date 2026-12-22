# Estado de cuenta del socio (PDF)

Decisión del 2026-12-21. En **Pagos** (panel web del socio) la tarjeta «Estado de cuenta» →
«Descargar PDF» baja un documento con todo lo del ciclo de ese grupo:

- **Tres cifras**: lo pagado en el ciclo (con cuánto fue de multas), lo atrasado hoy con su multa
  y el próximo pago con su fecha. Un socio suspendido ve «Te falta pagar» con todo lo pendiente.
- **Lo que pagaste, por concepto**: cuota, cuota de diciembre, agasajo, gestión, capital e interés
  del préstamo, multas y el total.
- **Lo que tienes por pagar**: cada cargo con su fecha, valor, multa de hoy y total (en rojo lo
  vencido). Las fechas son las mismas de «saldo» por WhatsApp: la cuota de diciembre adelantada
  lleva la de enero mientras no pase (docs/cuota-de-diciembre-en-enero.md).
- **Tus préstamos**: fecha, monto, plazo, tasa, capital devuelto y por pagar, interés pagado.
- **Tus pagos**: un renglón por comprobante (fecha, banco y número, a qué se aplicó, monto), con
  «Incluye $X de multa» y «El comprobante también pagó valores de otras personas» cuando un pago
  de familia cubrió a varios. Lo pagado con ahorro aparece como «Pagado con ahorro».

Mirando una cuenta adicional (docs/cuenta-adicional.md) el PDF es de esa cuenta.

**Desde la administración** (2026-12-21): en la ficha del socio (Miembros → socio) el botón
«Estado de cuenta (PDF)» baja exactamente el mismo documento que el socio descarga, para
mandárselo o revisarlo cuando pregunta. También lo tiene el administrador del grupo
(docs/admin-de-grupo.md), solo de su grupo.

## Cómo está hecho

- `GET /charges/statement/mine/group/:group` (`@Roles('user')`, el socio sale del JWT o su cuenta
  adicional con `?cuenta=`; quien no es del grupo recibe 403) → proxy
  `/api/user/groups/[slug]/statement`. La administración usa
  `GET /charges/group/:groupId/member/:userId/statement` (`@Roles('admin')` + `@GroupAdmin('read')`,
  403 si la persona no es del grupo) → `/api/admin/charges/group/[groupId]/member/[userId]/statement`.
- `MemberStatementService` solo lee: cargos, `voucher_allocations` + `vouchers`,
  `internal_transfers` recibidas y préstamos del socio en ese grupo.
- Los números los arma el puro `charges/member-statement.ts` (centavos, `money.ts`); los cargos
  pendientes se evalúan con `charges/open-charges.ts`, el mismo de «saldo» por WhatsApp, así el PDF
  y la respuesta por WhatsApp no pueden contradecirse.
- `charges/member-statement-pdf.ts` solo dibuja, con `pdfkit` 0.17 (puro JS; la 0.21 trae un
  `fontkit` solo-ESM que Jest no carga), Helvetica y la paleta de marca. Sin emojis: la fuente
  estándar no los tiene.

## Límites

- Solo el panel web (socio y administración); la app nativa no lo tiene todavía.
- Lo que el ahorro del socio pagó a OTRAS personas (pagar con ahorro, avales) no se lista.
