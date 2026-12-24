const ALERT_SEVERITIES = new Set(["critical", "high", "medium"]);
const LEVELS = { critical: "CRITICAL", high: "HIGH", medium: "MEDIUM" };

export function createNativeMonitorSnapshot(scan, previous = {}) {
  if (!scan || !Array.isArray(scan.signals)) throw new Error("Native scan result is missing signals.");
  const alertSignals = scan.signals
    .filter(signal => ALERT_SEVERITIES.has(signal.severity))
    .map(signal => ({ name: String(signal.label || signal.key), level: LEVELS[signal.severity] }));
  const fingerprint = alertSignals.map(signal => signal.name + ":" + signal.level).sort().join("|");
  const liquiditySignal = scan.signals.find(signal => signal.key === "liquidityUsd" && typeof signal.value === "number");
  const liquidity = liquiditySignal ? liquiditySignal.value : null;
  return {
    alertSignals,
    fingerprint,
    liquidity,
    shouldAlert: Boolean(fingerprint && fingerprint !== (previous.fingerprint || ""))
  };
}
