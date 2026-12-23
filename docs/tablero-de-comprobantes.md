# Tablero de comprobantes

Decisión del 2026-12-21. Revisar comprobantes → «Ver tablero» (`/admin/receipt-review/tablero`,
solo el administrador general) responde, para el último mes, 3 o 6 meses:

- **Cuánto se registra solo**: el % de pagos registrados que SOMA aplicó sin intervención, con el
  monto, y cuántos llegaron, se registraron a mano, siguen esperando o se descartaron.
- **Semana a semana** (lunes a domingo, hora de Ecuador): una barra por semana con los cuatro
  desenlaces.
- **Por qué no se registraron solos**: el último diagnóstico de cada comprobante registrado a mano
  o que sigue esperando (`shadow_voucher_decisions.diagnosis` → `code`/`summary`, el mismo texto
  del Centro de evidencias). «Sin motivo guardado» son comprobantes anteriores al diagnóstico.
  **Cada motivo se toca** (2026-12-23) y abre la lista de sus comprobantes: socio, grupo, hora de
  llegada, monto (lo registrado, o lo que leyó el OCR si sigue esperando) y «Ver comprobante». Los
  que esperan van primero (el más viejo arriba) con «Registrar pago», que abre la Caja del grupo
  con el panel de pago de ese socio y ese comprobante cargado (`?tab=pagos&pay=<socio>&intake=<id>`);
  uno sin socio identificado lleva a Revisar comprobantes.
- **Cuánto tardan**: la mediana de recibido → pago registrado, solo y a mano, y cuánto lleva el
  que más espera.
- **Por grupo**: recibidos, % solos y esperando (sin repetidos ni lo que no era pago).

Desenlaces (mismos criterios que Revisar comprobantes): voucher `auto_applied` = solo; otro
voucher = a mano; descartado (a mano o automático, repetido, pantalla de SOMA, no es ingreso) =
descartado; sin resolver con socio identificado = esperando; sin socio = esperando (sin
identificar).

`GET /receipt-review/dashboard?weeks=N` (admin, 1–52, solo lee) y
`GET /receipt-review/dashboard/cases?code=<motivo>&weeks=N` (la lista de un motivo, con la misma
clasificación: `reasonOf`/`buildReasonCases`) → puro `receipts/receipt-dashboard.ts`; el dibujo está en
`components/admin/receipt-review/ReceiptDashboard.tsx` (+ `ReasonCasesSheet.tsx`) con `lib/receiptDashboard.ts`.
