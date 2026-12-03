export function formatMoney(
  minor: number,
  currency: string,
  locale: string,
  fractionDigits = 2,
): string {
  if (!Number.isSafeInteger(minor))
    throw new Error("Money must use integer minor units");
  if (
    !Number.isInteger(fractionDigits) ||
    fractionDigits < 0 ||
    fractionDigits > 4
  )
    throw new Error("Invalid currency precision");
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(minor / 10 ** fractionDigits);
}
export function assetUrl(
  path: string | null,
  apiBase: string,
): string | undefined {
  if (!path) return undefined;
  const relative = apiBase.startsWith("/");
  const url = new URL(
    path,
    relative ? new URL(apiBase, "https://assets.invalid") : apiBase,
  );
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Unsafe asset URL");
  return relative && url.origin === "https://assets.invalid"
    ? url.pathname + url.search + url.hash
    : url.toString();
}
