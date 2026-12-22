# Revisar Pagos: elegir la forma de repartir con un toque

Decisión del 2026-12-21. Algunos comprobantes de familia admiten **dos repartos exactos** y por eso
nunca se aplican solos (docs/cuota-de-diciembre-en-enero.md). En enero de 2027, por ejemplo:

- $41 de una madre con su hija, sin texto: $40.50 de la madre + $0.50 de gestión de la hija, o
  $20.50 cada una.
- $61 con «mi cuota y la de enero de Gloria»: $40.50 del remitente + $20.50 de Gloria, o al revés.

Antes la administración tenía que marcar cada cargo a mano. Ahora el panel de pago (Caja → socio,
o desde Revisar Pagos) muestra «Este pago se puede repartir de N formas», con cada forma como un
botón (persona y monto). Al tocar una se precargan sus cargos y se confirma con el botón de
siempre; mientras no se elige, no se precarga ninguna.

Las formas las calcula `familyReadings` (`receipts/multi-user-allocation.ts`): primero lo del
remitente y el resto a sus familiares, con y sin su cuota de diciembre adelantada; solo las que
calzan exacto y sin dudas. Los familiares son los que nombra el texto junto con lo propio («mi
cuota y la de …»), o, sin nombres, los vinculados formalmente. `getPendingForMember` las devuelve
en `allocation.readings` solo si hay más de una.
