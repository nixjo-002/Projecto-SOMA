export type Receipt = {
  id: string;
  received_at: string;
  status: "processing" | "review" | "applied" | "dismissed";
  reason?: "manual" | "duplicate" | "replaced" | "soma_screen" | "unreadable" | "other" | null;
  detected?: number | null;
  personal?: number | null;
  unassigned?: number | null;
  items?: { concept: string; amount: number; fine: number }[];
};

export function confirmedPayment(r: Receipt) {
  return r.status === "applied" && (r.personal ?? 0) > 0 && !r.unassigned;
}

export function receiptStatus(r: Receipt) {
  switch (r.status) {
    case "processing":
      return ["Recibido", "Estamos procesando el archivo. Aún no se confirmó el abono. Espera antes de reenviarlo."];
    case "review":
      return [
        "En revisión",
        r.reason === "unreadable"
          ? "La lectura automática no terminó. Consulta a la administración antes de reenviar."
          : "La administración debe revisar la transferencia. Todavía no hay un pago confirmado.",
      ];
    case "applied":
      if (r.unassigned)
        return [
          "Pendiente de asignación",
          "La administración debe revisar la parte sin asignar. No vuelvas a transferir ese importe.",
        ];
      return !(r.personal && r.personal > 0)
        ? [
            "Comprobante registrado",
            "No hay un abono a tus cargos en este grupo. Consulta a la administración.",
          ]
        : ["Pago aplicado", "Revisa el saldo que queda en Por pagar."];
    case "dismissed":
      if (r.reason === "duplicate")
        return ["Comprobante duplicado", "Este envío no generó otro abono. Revisa tus pagos anteriores."];
      if (r.reason === "replaced")
        return ["Envío reemplazado", "Se registró otra copia del comprobante. Revisa tus pagos."];
      if (r.reason === "soma_screen")
        return ["Imagen no válida", "La imagen parece una captura de SOMA. Envía el comprobante del banco."];
      return [
        "No se registró el pago",
        "Consulta el motivo con la administración antes de volver a enviar el archivo.",
      ];
  }
}

// Un servidor anterior puede ignorar el filtro y devolver la lista completa.
export function matchingReceipt(history: Receipt[], requested?: string) {
  return requested ? history.filter(row => row.id === requested) : history;
}

export function receiptChanges(before: Receipt[], after: Receipt[]) {
  const prior = new Map(before.map((r) => [r.id, r]));
  const changed = after.filter((r) => {
    const old = prior.get(r.id);
    return (
      old &&
      (old.status !== r.status ||
        old.personal !== r.personal ||
        old.unassigned !== r.unassigned ||
        old.reason !== r.reason)
    );
  });
  const applied = changed.find((r) => r.status === "applied");
  return {
    notice: applied ?? changed[0],
    refresh:
      !!applied ||
      changed.some((r) => prior.get(r.id)?.status === "applied") ||
      (before.length > 0 && after.some((r) => r.status === "applied" && !prior.has(r.id))),
  };
}

export function matchingGroups<T extends { name: string; cycleYear: number }>(groups: T[], query: string) {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const terms = normalize(query.trim()).split(/\s+/);
  return groups.filter((g) => {
    const label = normalize(g.name + " " + g.cycleYear);
    return terms.every((term) => label.includes(term));
  });
}
