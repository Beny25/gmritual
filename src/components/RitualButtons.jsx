import { useAccount, useReadContract, useWriteContract, useSwitchChain, useBalance, useGasPrice } from "wagmi";
import { CONTRACT, ABI, DEFAULT_FEE_WEI } from "../logic/contract";
import { isCooldown, mark, autoReset, shortAddress } from "../logic/ritual";
import CooldownTimer from "./CooldownTimer";
import { useEffect, useState } from "react";
import { formatEther } from "viem";

// Gas re-checked in stage 2 (forge gas report, 7 Dec 2026):
// performRitual costs max ~48k gas even to an expensive (>2300-gas)
// collector, so the manual 120000n keeps a 2.5x headroom and still
// skips the Base simulation that used to fail with "Unknown Signature".
const RITUAL_GAS = 120000n;

// Tavern humor for a nearly-empty wallet (English, per Beny 7 Dec 2026).
const LOW_BALANCE_MSG = "Wallet's running on fumes — top up a crumb of ETH 🍺";

export default function RitualButtons({ onRitualDone }) {
  const { address, isConnected, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync, isPending } = useWriteContract();
  const [result, setResult] = useState(null); // { type, msg, hash }
  const [error, setError] = useState("");

  const { data: balance } = useBalance({
    address,
    chainId: 8453,
  });

  const { data: fee } = useReadContract({
    address: CONTRACT,
    abi: ABI,
    functionName: "fee",
    chainId: 8453,
  });

  // Collector is read live from the contract — never hardcoded.
  // (The old label called it an "EOA utama"; it is now an EIP-7702
  // delegated account, which is exactly why the payout fix exists.)
  const { data: collector } = useReadContract({
    address: CONTRACT,
    abi: ABI,
    functionName: "collector",
    chainId: 8453,
  });

  const ritualFee = fee ?? DEFAULT_FEE_WEI;

  // Live gas price, so the low-balance hint reflects the real cost:
  // fee + RITUAL_GAS at 2x current gas price. (The old check used a fixed
  // 0.0005 ETH buffer — ~600x the real Base cost — so it warned even when
  // a ritual only needed ~0.0000013 ETH total.) NOTE: this must stay AFTER
  // ritualFee is defined — referencing it earlier crashes the whole page
  // (temporal dead zone). That exact mistake blanked the site 7 Dec 2026.
  const { data: gasPrice } = useGasPrice({ chainId: 8453 });
  const gasReserve = gasPrice ? RITUAL_GAS * gasPrice * 2n : 5000000000000n;
  const minBalance = ritualFee + gasReserve;

  useEffect(() => {
    if (address) autoReset(address);
  }, [address]);

  if (!isConnected || !address) return null;

  async function sendRitual(type, msg) {
    if (isCooldown(type, address)) return;
    setError("");
    setResult(null);

    try {
      if (chainId !== 8453) {
        await switchChainAsync({ chainId: 8453 });
      }

      // INI KUNCINYA BIAR GAK UNKNOWN SIGNATURE TYPE:
      // Kita kasih gas manual + skip simulasi yang bikin fail
      const hash = await writeContractAsync({
        address: CONTRACT,
        abi: ABI,
        functionName: "performRitual",
        args: [msg],
        value: ritualFee,
        chainId: 8453,
        gas: RITUAL_GAS,
      });

      mark(type, address);
      setResult({ type, msg, hash });
      if (onRitualDone) onRitualDone();
    } catch (err) {
      // Kalau saldo kurang, wallet sendiri yang akan popup "Insufficient funds"
      // Kita gak alert manual, biar natural kayak miniapp biasa
      const message = err?.shortMessage || err?.message || "";
      console.log("Ritual failed:", message);
      if (message.toLowerCase().includes("insufficient")) {
        setError(LOW_BALANCE_MSG);
      } else if (!message.toLowerCase().includes("rejected") && !message.toLowerCase().includes("denied")) {
        setError("Ritual gagal — coba lagi");
      }
    }
  }

  const feeEth = fee ? formatEther(fee) : "0.00000033";
  const balEth = balance ? formatEther(balance.value).slice(0, 9) : "-";

  const shareText = result
    ? encodeURIComponent(`I just did my ${result.type} ritual on GM Ritual — blessed by onchain gods ✨ https://gmritual.vercel.app`)
    : "";

  const buttons = [
    { type: "GM", msg: "GM ⚡", label: "GM Ritual 🌞", cls: "gm" },
    { type: "GN", msg: "GN 🌙", label: "GN Ritual 🌙", cls: "gn" },
    { type: "SLEEP", msg: "GoSleep 😴", label: "GoSleep 😴", cls: "sleep" },
  ];

  return (
    <div className="ritual-wrapper" style={{ marginTop: 12 }}>
      {buttons.map(({ type, msg, label, cls }) => (
        <div key={type}>
          <button
            onClick={() => sendRitual(type, msg)}
            disabled={isCooldown(type, address) || isPending}
            className={`btn ${cls}`}
          >
            {isPending ? "..." : label}
          </button>
          <CooldownTimer type={type} address={address} />
        </div>
      ))}

      {result && (
        <div className="result-card">
          <div className="result-title">✨ Ritual blessed — {result.type}</div>
          <div className="result-msg">“{result.msg}”</div>
          <div className="result-row">
            Tx:&nbsp;
            <a href={`https://basescan.org/tx/${result.hash}`} target="_blank" rel="noreferrer">
              {result.hash.slice(0, 10)}…{result.hash.slice(-6)}
            </a>
          </div>
          <div className="share-row">
            <a
              className="share-btn"
              href={`https://x.com/intent/tweet?text=${shareText}`}
              target="_blank"
              rel="noreferrer"
            >
              Share on X
            </a>
            <a
              className="share-btn"
              href={`https://warpcast.com/~/compose?text=${shareText}`}
              target="_blank"
              rel="noreferrer"
            >
              Share on Farcaster
            </a>
          </div>
        </div>
      )}

      {error && <div className="error-line">⚠️ {error}</div>}

      <div className="ritual-meta">
        Fee: {feeEth} ETH + gas • Saldo: {balEth} ETH
        <br />
        Collector: {collector ? shortAddress(collector) : "…"}
        {balance && balance.value < minBalance && (
          <>
            <br />
            <span style={{ color: "#ff6b6b" }}>⚠️ {LOW_BALANCE_MSG}</span>
          </>
        )}
      </div>
    </div>
  );
}
