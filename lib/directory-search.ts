function normalizedText(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function directoryMatcher(query: string) {
  const terms = normalizedText(query).split(" ").filter(Boolean);
  const digits = /^[+\d().\s-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  return (fields: (string | undefined | null)[]) => {
    if (!terms.length) return true;
    if (digits.length >= 7) return fields.some(value => value?.replace(/\D/g, "").includes(digits));
    const searchable = fields.flatMap(value => {
      if (!value) return [];
      const text = normalizedText(value);
      return [text, text.replaceAll(" ", "")];
    });
    return terms.every(term => searchable.some(text => text.includes(term)));
  };
}
