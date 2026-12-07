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

const feedClient = createPublicClient({
  chain: base,
  transport: http("https://mainnet.base.org"),
});

const RITUAL_PERFORMED = parseAbiItem(
  "event RitualPerformed(address indexed user, string message, uint256 timestamp)"
);

// Read the most recent RitualPerformed events from the OG contract.
// Scans backwards in chunks so a public RPC never gets one giant range.
// Any RPC failure returns [] — the feed degrades to an empty state,
// it never breaks the page.
export async function fetchRecentRituals(limit = 20) {
  const found = [];
  try {
    const latest = await feedClient.getBlockNumber();
    const CHUNK = 100000n; // ~2.3 days of Base blocks per chunk
    const MAX_BACK = 2000000n; // ~46 days back — covers the OG contract's life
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

