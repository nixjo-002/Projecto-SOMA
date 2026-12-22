# Cuota de diciembre en enero

Decisión del usuario (2026-12-19) para el grupo 2027: no hay agasajo y la cuota de ahorro de
diciembre (que no se cobra en diciembre, «Sin cuota en diciembre») se paga por adelantado en enero,
para que ese ahorro se preste desde el primer mes. Enero = $40 de ahorro + $0,50 de gestión.

## Cómo se guarda

Dos cargos `fee` del período `2027-01` por socio, distinguidos por `charges.part` (migración
`1789360000000_charge-part`, la restricción única pasó a `(group_id, user_id, period, type, part)`):

| part | monto | vence | qué es |
|---|---|---|---|
| 0 | $20 | 12/01 | la cuota de enero |
| 1 | $20 | 12/02 | la de diciembre adelantada: se paga por partes, multa solo desde el 13/02 sobre lo que falte |

Todo cargo anterior es `part = 0`, así que los `ON CONFLICT (group_id, user_id, period, type, part)`
se comportan como antes. Un cargo con `part = 1` lo crea solo un script de datos (no hay botón).

La ficha y el reglamento NO dicen que la parte de diciembre se puede pagar por partes ni que vence en febrero (decisión del usuario 2026-12-19: el socio solo debe pagar los $40,50 en enero); es una tolerancia del sistema.

## Qué lo trata bien sin código propio

- Multa, reparto automático de un comprobante y panel del socio van por `due_date`.
- Recordatorios, «pendientes», cierre y bolsas de capital van por tipo y período: es una cuota de enero.
- La bienvenida lo nombra «Cuota de diciembre (adelantada)» (una `fee` que vence después de su mes,
  `group-welcome.ts`) dentro de los $40.50 de enero, sin nota de plazo. La app y los recordatorios sí
  muestran su vencimiento real (12/02) cuando lo listan.
- Mes con atraso: si cualquiera de las dos se paga tarde, enero cuenta como un mes con atraso.

## Pantallas de administración

Caja, el panel de pago y el detalle de la matriz guardaban una sola cuota por socio y mes, y la
segunda pisaba a la primera. Ahora `frontend/src/lib/advanceFee.ts` (`isAdvanceFee`,
`carriesForward`) la trata como el agasajo: fila propia «Cuota de diciembre» con su id y arrastre
al mes actual mientras falte. En la matriz anual, enero muestra la suma ($40). Cambiar el
vencimiento de un mes («Editar fecha») no mueve la cuota de diciembre (`part = 0` en
`updateDueDateByPeriod`).

## Lo que ve el socio (web y app)

`enrichAll` (`memberFinance.ts`) le pone `shownLabel` «Cuota de diciembre» y, mientras no pase el
vencimiento de la cuota de su mes, `shownDue` = ese vencimiento: Inicio y Pagos muestran «12 de
enero: $40.50» (cuota, cuota de diciembre, gestión), como dice el comunicado. Si al 12/01 falta
algo de ella, pasa sin multa al grupo del 12/02. La multa usa siempre `due_date`. La app nativa y
la Caja nativa usan las mismas funciones.

## WhatsApp (revisado con la simulación de enero, 2026-12-21)

Se corrió del 31/12 al 15/02 con el código real sobre una copia local de producción (cola de
WhatsApp falsa, nada enviado):

- 1/01: bienvenida + PDF una vez por teléfono (25 teléfonos, 34 socios), con «$40.50» al 12/01;
  ese día no sale el recordatorio. Ningún mensaje de enero menciona febrero ni el 12/02.
- Recordatorio diario (`advanceFeeDisplay` en `notification-automation.service.ts`): la parte de
  diciembre va en su propia línea «Cuota de diciembre» y, durante enero, con la fecha límite de
  enero; desde febrero muestra la suya. Antes salía sumada a la de enero («Cuota mensual $40.00,
  Fechas límite: Ene 13/02 · Ene 13/01»), anunciando el plazo.
- Multa: desde el 13/01 solo sobre la cuota de enero; la de diciembre (también un saldo parcial de
  $10.50 tras pagar $30) no tiene multa hasta el 13/02.
- «Mes con atraso»: la parte de diciembre impaga al 12/02 cuenta para enero y se nombra
  «Cuota de diciembre» (antes «Cuota mensual … vencía el 12/02»).

## Socio que entra tarde

«Cuotas del socio nuevo» (`groups/member-charges.ts`) copia la cuota de enero con su parte de
diciembre: la plantilla agrupa por `part` y la parte 1 va dentro del mes (`extraParts`, el modal
muestra «Ene lleva además la cuota de diciembre: $20.00, vence el 12/02»); asignar enero crea las
dos filas, cada una con su vencimiento.

## Comprobantes por WhatsApp

`AllocationService` toma la parte de diciembre como cargo de enero (su `period`, no el mes de su
vencimiento): sin eso, en enero ni un pago exacto de $40.50 calzaba. Pagar $20.50 sigue siendo la
cuota de enero sin ambigüedad (la de diciembre con el mismo monto se trata como el mismo pago y se
prefiere la que vence antes). Un pago que cubre todo lo de enero y deja parcial solo la cuota de
diciembre (p. ej. $30 → $9.50 a diciembre) es un reparto limpio (`partialIsAdvanceFee`) y se aplica
solo; cualquier otro parcial sigue yendo a Revisar Pagos.

## Comprobantes de familias (simulación del 21/12/2026)

Con remitente y familiares en la copia local, por el camino real (`ShadowModeService`):

- Sin texto, el total exacto de la familia ($81, $121.50) se reparte solo.
- «Pago de Lucía» (sin nada del remitente: `mentionsSelf` en `payment-text-hints.ts` busca
  «mi cuota», «lo mío», «también», «incluida»…) se prueba primero SOLO con la persona nombrada.
  Antes, si remitente y familiar debían lo mismo, quedaba ambiguo y ganaba el pago propio exacto
  del remitente: el dinero del familiar se registraba a quien envió la foto. Si lo nombrado no
  calza (`namesOnlyOthers`), va a revisión, nunca al remitente.
- Nombres guardados con espacio final («Mateo ») no se encontraban en «pago de Mateo»:
  `findMentionedDependents` ahora recorta.
- La confirmación de un pago que fue todo de otra persona la nombra en tercera persona
  («Registramos un pago de $20.50 para Lucía…», «A Lucía todavía le queda…»), no «Quedas al día».
- Los comprobantes subidos desde la web o la app usan su propio texto («Mi parte y pago de Ana», de
  «¿También pagas por alguien?»); antes el texto se ignoraba y el reparto no veía a esas personas.
- «Mi cuota y la de enero de Ana» ($61) y un parcial nombrado («pago de Mateo» $30) van a
  revisión: hay más de una forma de repartirlos.

Segunda vuelta (21/12/2026):

- **$41 de una familia sin texto ya no se aplica solo.** Se repartía $40.50 al remitente y $0.50 (la
  gestión) al familiar, cuando lo más probable es $20.50 cada uno. Ahora `buildFamilyResidualAllocation`
  prueba también el reparto sin la cuota de diciembre del remitente (`skipAdvanceFee`); si ese
  otro reparto también calza, hay dos lecturas y va a revisión. $81 y $121.50 siguen aplicándose solos.
- **Un pago parcial con UN familiar nombrado se aplica como si lo pagara él** («pago de Mateo» $30:
  gestión, enero y $9.50 de su cuota de diciembre), con la misma regla que un socio solo
  (`isUnambiguousMatch`, ahora en `allocation.service.ts`). La revisión dentro del bloqueo de
  `AutoApplyService` usa el reparto propio de esa persona cuando hay un solo candidato.
- «Mi cuota y la de enero de Ana» ($61) sigue en revisión: quién paga la cuota de diciembre admite
  dos lecturas.
