import { useAccount, useReadContract, useReadContracts, useWriteContract, useSwitchChain } from "wagmi";
import { FACTORY_ADDRESS, FACTORY_ABI, ABI } from "../logic/contract";
import { isCooldown, mark, shortAddress } from "../logic/ritual";
import { formatEther } from "viem";
import { useState } from "react";

// Browse factory rituals: grid of community rituals with a GM button each.
// Until the factory is deployed (stage 3), shows an honest empty state.
function RitualCard({ address }) {
  const { address: wallet, isConnected, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync, isPending } = useWriteContract();
  const [done, setDone] = useState("");

  const { data } = useReadContracts({
    contracts: [
      { address, abi: ABI, functionName: "message", chainId: 8453 },
      { address, abi: ABI, functionName: "fee", chainId: 8453 },
      { address, abi: ABI, functionName: "collector", chainId: 8453 },
    ],
  });
  const [message, fee, collector] = data || [];
  const name = message?.result || shortAddress(address);
  const feeEth = fee?.result !== undefined ? formatEther(fee.result) : "…";

  async function gm() {
    if (!isConnected || !wallet) return;
    if (isCooldown(address, wallet)) return;
    try {
      if (chainId !== 8453) {
        await switchChainAsync({ chainId: 8453 });
      }
      await writeContractAsync({
        address,
        abi: ABI,
        functionName: "performRitual",
        args: ["GM ⚡"],
        value: fee?.result ?? 0n,
        chainId: 8453,
        gas: 120000n,
      });
      mark(address, wallet);
      setDone("Blessed ✨");
    } catch {
      setDone("");
    }
  }

  return (
    <div className="browse-card">
      <div className="browse-name">{name}</div>
      <div className="browse-meta">
        Fee {feeEth} ETH • Collector {collector?.result ? shortAddress(collector.result) : "…"}
      </div>
      <div className="browse-meta">
        <a href={`https://basescan.org/address/${address}`} target="_blank" rel="noreferrer">
          {shortAddress(address)}
        </a>
      </div>
      <button
        className="btn gm browse-btn"
        onClick={gm}
        disabled={!isConnected || isPending || (wallet && isCooldown(address, wallet))}
      >
        {done || (isPending ? "…" : "GM on it 🌞")}
      </button>
    </div>
  );
}

export default function BrowseRituals() {
  const { data: rituals, isLoading } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: FACTORY_ABI,
    functionName: "getAllRituals",
    chainId: 8453,
    query: { enabled: Boolean(FACTORY_ADDRESS) },
  });

  if (!FACTORY_ADDRESS) {
    return (
      <div className="page-note">
        No community rituals yet — the factory deploys in stage 3.
        Once it is live, every ritual anyone creates shows up here.
      </div>
    );
  }

  if (isLoading) return <div className="feed-empty">Loading rituals…</div>;

  if (!rituals || rituals.length === 0) {
    return (
      <div className="page-note">
        No rituals created yet — be the first. <a href="#/create">Create one →</a>
      </div>
    );
  }

  return (
    <div className="browse-grid">
      {rituals.map((addr) => (
        <RitualCard key={addr} address={addr} />
      ))}
    </div>
  );
}
