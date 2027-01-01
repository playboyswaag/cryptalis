export function monitorFlag(value) {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "yes"].includes(normalized)) return true;
    if (["false", "no"].includes(normalized)) return false;
  }
  return null;
}

export function monitorNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function maxCompleteShare(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  let maximum = -Infinity;
  for (const value of values) {
    const number = monitorNumber(value);
    if (number === null || number < 0 || number > 1) return null;
    maximum = Math.max(maximum, number);
  }
  return Number.isFinite(maximum) ? maximum : null;
}

export function sumCompleteDexLiquidity(pools) {
  if (!Array.isArray(pools) || pools.length === 0) return null;
  let total = 0;
  for (const pool of pools) {
    if (!pool || typeof pool !== "object" || Array.isArray(pool)) return null;
    const liquidity = monitorNumber(pool.liquidity);
    if (liquidity === null || liquidity < 0) return null;
    total += liquidity;
    if (!Number.isFinite(total)) return null;
  }
  return total;
}

export function monitorTaxPercent(value) {
  const number = monitorNumber(value);
  if (number === null || number < 0) return null;
  const percent = number <= 1 ? number * 100 : number;
  return percent <= 100 ? percent : null;
}

export function nativeLiquidityValue(signals) {
  if (!Array.isArray(signals)) return null;
  const signal = signals.find(item => item && item.key === "liquidityUsd");
  const value = signal?.value;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

// A missing or malformed sample breaks continuity: never compare a later
// observation against a stale liquidity baseline.
export function nextLiquidityBaseline(value, explicitlyNotListed = false) {
  if (explicitlyNotListed || typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return value;
}
