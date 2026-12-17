export function callHref(value: string | null | undefined) {
  const number = value?.replace(/[\s().-]/g, "") ?? "";
  if (/^\+[1-9]\d{7,14}$/.test(number)) return `tel:${number}`;
  if (/^\d{10}$/.test(number)) return `tel:+91${number}`;
  if (/^91\d{10}$/.test(number)) return `tel:+${number}`;
  return undefined;
}
