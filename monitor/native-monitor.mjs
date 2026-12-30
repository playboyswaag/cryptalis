export const SUPPORTED_NATIVE_CHAINS = new Set(["tron","bitcoin","solana","ton","xrpl","sui","aptos","cosmos-hub","near","polkadot","cardano"]);
const ALERT_SEVERITIES = new Set(["critical", "high", "medium"]);
const LEVELS = { critical: "CRITICAL", high: "HIGH", medium: "MEDIUM" };

export function createNativeMonitorSnapshot(scan, previous = {}) {
  if (!scan || !Array.isArray(scan.signals)) throw new Error("Native scan result is missing signals.");
  const alertSignals = scan.signals
    .filter(signal => ALERT_SEVERITIES.has(signal.severity))
    .map(signal => ({ name: String(signal.label || signal.key), level: LEVELS[signal.severity] }));
  // TRONSCAN's explicit "not listed on Sun.io" status invalidates its
  // liquidity figure as a DEX baseline, even if a stale/contradictory value
  // appears in the same response.
  const dexListedSignal = scan.signals.find(signal => signal.key === "dexListed");
  const liquidityBaselineReset = dexListedSignal?.value === false;
  const liquiditySignal = scan.signals.find(signal => signal.key === "liquidityUsd" && typeof signal.value === "number");
  const liquidity = liquidityBaselineReset ? null : liquiditySignal ? liquiditySignal.value : null;
  if (liquidity !== null && typeof previous.liquidity === "number" && previous.liquidity > 0) {
    const drop = Math.max(0, (1 - liquidity / previous.liquidity) * 100);
    if (drop >= 30) alertSignals.push({ name: "DEX liquidity dropped " + drop.toFixed(2) + "% since previous check", level: "HIGH" });
  }
  const fingerprint = alertSignals.map(signal => signal.name + ":" + signal.level).sort().join("|");
  return {
    alertSignals,
    fingerprint,
    liquidity,
    liquidityBaselineReset,
    shouldAlert: Boolean(fingerprint && fingerprint !== (previous.fingerprint || ""))
  };
}
