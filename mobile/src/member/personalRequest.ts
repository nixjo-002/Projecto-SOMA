// Cada mes de finanzas personales tiene su propia copia local.
export const personalRequest = (month: string) => ({ path: `personal?month=${month}`, key: `personal-${month}` });
