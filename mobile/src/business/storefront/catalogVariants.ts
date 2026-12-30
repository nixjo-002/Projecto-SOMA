type Option = {
  id: string;
  name: string;
  category: string;
  price: number;
  pictured: boolean;
  variantGroup?: string;
};

export function variantLabel(item: Pick<Option, "name" | "variantGroup">) {
  const group = item.variantGroup?.trim().replace(/\s+/g, " ");
  return group ? group + " · " + item.name : item.name;
}

function presentation(item: Option) {
  if (item.variantGroup?.trim()) return;
  const match = /^(.+?)\s+·\s+(unidad|porción|entera|entero|caja de [1-9]\d*)$/iu.exec(item.name.trim());
  if (!match) return;
  const title = match[1].trim();
  const key = JSON.stringify([item.category ?? "", title.normalize("NFC").toLowerCase()]);
  return { title, key, label: match[2] };
}

export function catalogCards<T extends Option>(items: T[], category = "", infer = false) {
  // A duplicate presentation makes the entire inferred family ambiguous.
  const families = new Map<string, Set<string> | null>();
  if (infer) {
    for (const item of items) {
      const part = presentation(item);
      if (!part) continue;
      const labels = families.get(part.key);
      if (labels === null) continue;
      const label = part.label.toLowerCase();
      families.set(part.key, labels?.has(label) ? null : (labels ?? new Set<string>()).add(label));
    }
  }
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = item.variantGroup?.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
    const part = infer && presentation(item);
    const key = group
      ? "group:" + group
      : part && families.get(part.key)
        ? "family:" + part.key
        : "item:" + item.id;
    const options = groups.get(key);
    if (options) options.push(item);
    else groups.set(key, [item]);
  }
  return Array.from(groups.values()).flatMap((options) => {
    const matches = category ? options.filter((item) => item.category === category) : options;
    if (!matches.length) return [];
    const product = matches.find((item) => item.pictured) ?? matches[0];
    const grouped = matches.length > 1;
    const family = grouped && infer ? presentation(options[0]) : undefined;
    return [
      {
        product,
        options: matches,
        grouped,
        title: grouped ? (family?.title ?? options[0].variantGroup!) : variantLabel(product),
        labels: matches.map((item) => (family ? presentation(item)!.label : item.name)),
        minimum: Math.min(...matches.map((item) => item.price)),
      },
    ];
  });
}
