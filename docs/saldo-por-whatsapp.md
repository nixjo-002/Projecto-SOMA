# «Saldo» por WhatsApp

Decisión del 2026-12-21. Un socio escribe por privado al número de SOMA «saldo», «¿cuánto debo?»,
«cuánto tengo que pagar este mes», «mi estado de cuenta»… y SOMA le responde con lo mismo que ve en
su panel. SOMA solo contesta: el socio escribió primero (regla de siempre).

## Qué responde

`buildBalanceReplyMessage` (`messaging/message-catalog.ts`, en la galería del panel como
«Respuesta a «saldo»»):

- **Atrasado**: lo que falta de los cargos cuya fecha ya pasó (día de Ecuador), con la multa al día
  (`ChargesService.liveFineForCharge`, la misma del pago) y «la multa sube cada día».
- **Próximo pago**: lo que vence en la fecha más cercana todavía por llegar. La cuota de diciembre
  adelantada se anuncia con la fecha de enero mientras no pase (`advanceFeeDisplay`, igual que el
  recordatorio); después, con la suya (15/02).
- Un socio **suspendido** no tiene calendario: se le dice todo lo que le falta.
- La **cuenta para pagar** del grupo, solo si debe algo.

Por **quién** responde: las personas cuyos avisos llegan a ese teléfono, con la regla de
`messaging/recipients.ts` (el propio socio, sus dependientes `head_only`/`both`, sus cuentas
adicionales, SOMA para su responsable). Con varias, una línea por persona. Un mensaje por grupo
**abierto** (`openGroupSql`); los grupos cerrados no responden.

## Cuándo no responde

- Mensajes en un grupo de WhatsApp (solo chats privados).
- Avisos de un pago hecho («ya pagué el saldo», «te envío el comprobante»): `isBalanceQuestion`
  (`receipts/balance-inquiry.ts`) los descarta.
- Un texto cerca de un comprobante (se usa como pista del pago, como siempre).
- Números que no son de ningún socio de un grupo abierto.
- Más de una vez cada 10 minutos o más de 6 al día por teléfono (`notification_logs.subtype =
  'balance_inquiry'`, reloj real).

Va por la cola durable con prioridad `high` (es una respuesta) y cuenta en el tope de 100 al día.
Código: `BalanceInquiryService` (`receipts/`), llamado desde `ReceiptsTextWebhookService` antes del
pedido de préstamo por WhatsApp (las dos frases no se cruzan: la de préstamo descarta «saldo» y «debo»).
