export function messageParts(text: string) {
  return text.split(/(\*[^*\n]+\*)/g).map((part, index) => ({
    bold: index % 2 === 1,
    text: index % 2 === 1 ? part.slice(1, -1) : part,
  }));
}

export function recipientInfo(message: { name: string; people: string[]; sent?: boolean }) {
  const others = message.people.filter((name) => name !== message.name);
  const names = others.length
    ? (others.length === message.people.length ? "Para " : "También para ") + others.join(", ")
    : "";
  const status = message.sent === undefined ? "" : message.sent ? "Enviado" : "Pendiente";
  return [status, names].filter(Boolean).join(" · ");
}
