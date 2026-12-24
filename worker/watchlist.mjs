import { isValidNativeAddress } from "./native-adapters.mjs";

export const MAX_WATCHLIST_ITEMS = 5;
const EVM_CHAIN_IDS = new Set(["1","56","137","42161","8453","10","43114","324","59144"]);
const NATIVE_CHAINS = new Set(["tron","bitcoin","solana","ton","xrpl","sui"]);

export function normalizeWatchlistEntry(body = {}) {
  const address = String(body.address || "").trim();
  if (!address || address.length > 128) throw new Error("A valid asset address is required.");
  const chain = String(body.chain || "").toLowerCase();
  if (NATIVE_CHAINS.has(chain)) {
    if (!isValidNativeAddress(chain, address)) throw new Error("Invalid " + chain.toUpperCase() + " address.");
    const canonicalAddress = (chain === "bitcoin" && address.toLowerCase().startsWith("bc1")) || (chain === "ton" && /^-?\d+:/i.test(address)) ? address.toLowerCase() : address;
    return {
      id: "native:" + chain + ":" + canonicalAddress,
      kind: "native",
      chain,
      address,
      label: String(body.label || address).trim().slice(0, 48) || address,
      addedAt: new Date().toISOString()
    };
  }
  const chainId = String(body.chainId || "");
  if (!EVM_CHAIN_IDS.has(chainId)) throw new Error("Unsupported EVM network.");
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("Invalid EVM token contract address.");
  return {
    id: "evm:" + chainId + ":" + address.toLowerCase(),
    kind: "evm",
    chain: "evm",
    chainId,
    address,
    label: String(body.label || address).trim().slice(0, 48) || address,
    addedAt: new Date().toISOString()
  };
}

export function addWatchlistEntry(existing, entry) {
  const list = Array.isArray(existing) ? existing : [];
  if (list.some(item => item.id === entry.id)) return { items: list, added: false };
  if (list.length >= MAX_WATCHLIST_ITEMS) throw new Error("Watchlist limit is " + MAX_WATCHLIST_ITEMS + " assets.");
  return { items: [...list, entry], added: true };
}

export function removeWatchlistEntry(existing, id) {
  const list = Array.isArray(existing) ? existing : [];
  return list.filter(item => item.id !== id);
}
