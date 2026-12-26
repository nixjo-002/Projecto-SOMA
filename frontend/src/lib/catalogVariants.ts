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

export function catalogCards<T extends Option>(items: T[], category = "") {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = item.variantGroup?.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
    const key = group ? "group:" + group : "item:" + item.id;
    const options = groups.get(key);
    if (options) options.push(item);
    else groups.set(key, [item]);
  }
  return Array.from(groups.values()).flatMap((options) => {
    const matches = category ? options.filter((item) => item.category === category) : options;
    if (!matches.length) return [];
    const product = matches.find((item) => item.pictured) ?? matches[0];
    const grouped = matches.length > 1;
    return [
      {
        product,
        options: matches,
        grouped,
        title: grouped ? options[0].variantGroup! : variantLabel(product),
        minimum: Math.min(...matches.map((item) => item.price)),
      },
    ];
  });
}
