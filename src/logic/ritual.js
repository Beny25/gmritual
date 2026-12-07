// === Cooldown Logic ===

function getTodayUTC() {
  const now = new Date();
  return now.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function mark(type, address) {
  const key = `ritual_${type}_${address}`;
  localStorage.setItem(key, getTodayUTC());
}

export function isCooldown(type, address) {
  const key = `ritual_${type}_${address}`;
  const last = localStorage.getItem(key);
  if (!last) return false;

  return last === getTodayUTC(); // Cooldown sampai reset pukul 00 UTC
}

export function getCooldownRemaining(type, address) {
  if (!isCooldown(type, address)) return 0;

  const now = new Date();
  const nextUTC = new Date(now);
  nextUTC.setUTCHours(24, 0, 0, 0); // Reset jam 00 UTC berikutnya

  return Math.max(0, nextUTC - now);
}

export function autoReset(address) {
  ["GM", "GN", "SLEEP"].forEach((type) => {
    if (!isCooldown(type, address)) {
      localStorage.removeItem(`ritual_${type}_${address}`);
    }
  });
}

// === Ritual feed (on-chain RitualPerformed events) ===

import { createPublicClient, http, parseAbiItem } from "viem";
import { base } from "viem/chains";
import { CONTRACT } from "./contract";

// Feed RPC: mainnet.base.org rate-limits eth_getLogs (HTTP 429) so the
// feed loaded forever, then showed a wrong "No rituals yet". PublicNode
// answers the same range instantly (verified 7 Dec 2026 — returned all 4
// flagship rituals). Writes still go through wagmi/mainnet.base.org.
const feedClient = createPublicClient({
  chain: base,
  transport: http("https://base.publicnode.com"),
});

const RITUAL_PERFORMED = parseAbiItem(
  "event RitualPerformed(address indexed user, string message, uint256 timestamp)"
);

// Read the most recent RitualPerformed events from the flagship contract.
// Scans backwards in small chunks so a public RPC never gets one giant
// range (100k-block ranges get HTTP 429 on mainnet.base.org). If EVERY
// chunk fails, throws — the feed then shows "Couldn't reach Base" instead
// of the misleading "No rituals yet". Any RPC failure returns [] only
// when at least one chunk answered.
export async function fetchRecentRituals(limit = 20) {
  const found = [];
  let okChunks = 0;
  try {
    const latest = await feedClient.getBlockNumber();
    const CHUNK = 10000n; // ~14 min of Base blocks per chunk
    const MAX_BACK = 200000n; // ~4.6 days back — flagship is days old
    let to = latest;
    let from = latest > CHUNK ? latest - CHUNK : 0n;
    let scanned = 0n;

    while (found.length < limit && scanned < MAX_BACK && to > 0n) {
      let logs = [];
      try {
        logs = await feedClient.getLogs({
          address: CONTRACT,
          event: RITUAL_PERFORMED,
          fromBlock: from,
          toBlock: to,
        });
        okChunks++;
      } catch {
        logs = []; // chunk failed — skip it, keep scanning older blocks
      }
      for (const log of logs.reverse()) {
        found.push({
          user: log.args.user,
          message: log.args.message,
          timestamp: Number(log.args.timestamp) * 1000,
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
        });
        if (found.length >= limit) break;
      }
      scanned += to - from;
      to = from;
      from = from > CHUNK ? from - CHUNK : 0n;
      if (from === 0n && to === 0n) break;
    }
  } catch {
    return [];
  }
  // No ritual found AND no chunk ever answered: the RPC is down, not the
  // wall empty. Throw so the feed shows "Couldn't reach Base" instead of
  // the misleading "No rituals yet". (Must stay outside the try above —
  // throwing inside it would be swallowed by its own catch.)
  if (found.length === 0 && okChunks === 0) {
    throw new Error("ritual feed RPC unavailable");
  }
  return found.slice(0, limit);
}

export function shortAddress(a) {
  if (!a) return "";
  return a.slice(0, 6) + "…" + a.slice(-4);
}

export function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

