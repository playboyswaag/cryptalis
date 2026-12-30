export function parseProviderFlag(value) {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (["true", "yes"].includes(normalized)) return true;
  if (["false", "no"].includes(normalized)) return false;
  return null;
}

export function parseProviderNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function parseTaxPercent(value) {
  const number = parseProviderNumber(value);
  if (number === null || number < 0) return null;
  const percent = number <= 1 ? number * 100 : number;
  return percent <= 100 ? percent : null;
}


export function isExplicitlyNotInDex(value) {
  if (value === false || value === 0 || value === "0") return true;
  return typeof value === "string" && ["false", "no"].includes(value.trim().toLowerCase());
}

export function sumDexLiquidity(pools, isInDex) {
  // Match the scanner: an explicit provider "not in DEX" flag overrides
  // any contradictory pool payload and must not become a liquidity baseline.
  if (isExplicitlyNotInDex(isInDex)) return null;
  if (!Array.isArray(pools) || pools.length === 0) return null;
  let total = 0;
  for (const pool of pools) {
    if (!pool || typeof pool !== "object" || Array.isArray(pool)) return null;
    const liquidity = parseProviderNumber(pool.liquidity);
    if (liquidity === null || liquidity < 0) return null;
    total += liquidity;
    if (!Number.isFinite(total)) return null;
  }
  return total;
}
