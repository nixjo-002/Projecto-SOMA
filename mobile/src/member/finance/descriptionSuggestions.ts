export function descriptionSuggestions(descriptions: readonly string[]) {
  const indexed = descriptions.map((label) => ({ label, search: label.toLocaleLowerCase("es-EC") }));
  return (typed: string) => {
    const query = typed.trim().toLocaleLowerCase("es-EC");
    const matches: { key: string; label: string }[] = [];
    for (const { label, search } of indexed) {
      if (search === query || !search.includes(query)) continue;
      matches.push({ key: label, label });
      if (matches.length === 5) break;
    }
    return matches;
  };
}
