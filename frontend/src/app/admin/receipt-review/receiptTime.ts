// Postgres entrega los timestamps históricos sin offset. En SOMA se guardan en UTC;
// añadirlo explícitamente evita que el navegador interprete "18:21" como hora local.
export function formatReceiptReceivedAt(value: string): string {
  const utcValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
    ? value
    : `${value.replace(" ", "T")}Z`;
  const date = new Date(utcValue);
  if (Number.isNaN(date.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
