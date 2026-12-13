// Sizes for people: "48.3 GB", "640 MB", "12 KB" – one decimal from a gigabyte up, in the language's own number format.
// (Settings › Games › Storage and Data folder, the desktop app's data-move window.)
export function sizeText(bytes, lang = 'en') {
  const n = Math.max(0, Number(bytes) || 0);
  const [v, unit, digits] = n >= 1024 ** 3 ? [n / 1024 ** 3, 'GB', 1] : n >= 1024 ** 2 ? [n / 1024 ** 2, 'MB', 0] : [Math.max(n ? 1 : 0, n / 1024), 'KB', 0];
  let num = v.toFixed(digits);
  try {
    num = v.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  } catch {
    // an unknown locale: "48.3"
  }
  return `${num} ${unit}`;
}
