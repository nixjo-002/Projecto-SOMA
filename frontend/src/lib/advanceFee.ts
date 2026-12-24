/**
 * Cuota de diciembre adelantada en enero (docs/cuota-de-diciembre-en-enero.md): un segundo cargo
 * `fee` del mismo mes, con `part > 0`, que vence después (15/02) y se arrastra al mes actual
 * mientras falte, igual que el agasajo. Las pantallas que guardaban UNA cuota por socio y mes la
 * perdían.
 */
export const ADVANCE_FEE_LABEL = 'Cuota de diciembre';

export function isAdvanceFee(charge: { type?: string | null; part?: number | string | null }): boolean {
    return charge.type === 'fee' && Number(charge.part || 0) > 0;
}

/** Valores que se piden desde su mes y se arrastran al mes actual mientras falten. */
export function carriesForward(charge: { type?: string | null; part?: number | string | null }): boolean {
    return charge.type === 'agasajo' || charge.type === 'Agasajo' || isAdvanceFee(charge);
}
