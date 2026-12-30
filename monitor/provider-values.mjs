export function parseProviderNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || !/^[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function parseTaxPercent(value) {
  const number = parseProviderNumber(value);
  if (number === null || number < 0) return null;
  const percent = number <= 1 ? number * 100 : number;
  return percent <= 100 ? percent : null;
}
