import { useState } from "react";
import { useAccount, useWriteContract, useSwitchChain, usePublicClient } from "wagmi";
import { parseEther, formatEther, parseEventLogs } from "viem";
import { FACTORY_ADDRESS, FACTORY_ABI, DEFAULT_FEE_WEI } from "../logic/contract";

// "Create My Ritual" — deploy your own ritual via the factory.
// Free at launch, anyone may deploy, creator-chosen fee.
// Until the factory is deployed (stage 3), the form is honestly disabled
// with an explanation instead of pointing at a dead address.
export default function CreateRitual() {
  const { address, isConnected, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync, isPending } = useWriteContract();
  const publicClient = usePublicClient();

  const [name, setName] = useState("");
  const [feeEth, setFeeEth] = useState("0.00000033");
  const [collector, setCollector] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null); // { ritual, name, fee }

  const factoryLive = Boolean(FACTORY_ADDRESS);

  async function create() {
    setError("");
    setCreated(null);
    if (!factoryLive) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 3) {
      setError("Give your ritual a name (min 3 characters).");
      return;
    }
    let fee;
    try {
      fee = parseEther(feeEth || "0");
    } catch {
      setError("Fee must be a number in ETH (e.g. 0.00000033).");
      return;
    }
    const collectorAddr = (collector.trim() || address || "").trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(collectorAddr)) {
      setError("Collector must be a valid 0x address.");
      return;
    }

    try {
      if (chainId !== 8453) {
        await switchChainAsync({ chainId: 8453 });
      }
      const hash = await writeContractAsync({
        address: FACTORY_ADDRESS,
        abi: FACTORY_ABI,
        functionName: "createRitual",
        args: [collectorAddr, fee, trimmedName],
        chainId: 8453,
        gas: 400000n, // forge gas report: createRitual ≈ 234k max
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const logs = parseEventLogs({ abi: FACTORY_ABI, logs: receipt.logs });
      const createdLog = logs.find((l) => l.eventName === "RitualCreated");
      setCreated({
        ritual: createdLog ? createdLog.args.ritual : null,
        name: trimmedName,
        fee: formatEther(fee),
        hash,
      });
    } catch (err) {
      const message = err?.shortMessage || err?.message || "";
      if (message.toLowerCase().includes("rejected") || message.toLowerCase().includes("denied")) {
        setError("Transaction rejected in wallet.");
      } else if (message.toLowerCase().includes("insufficient")) {
        setError("Not enough ETH for gas — top up a little.");
      } else {
        setError("Deploy failed — please try again.");
      }
    }
  }

  if (!isConnected) {
    return (
      <div className="page-note">
        Connect your wallet to create your own ritual.
      </div>
    );
  }

  if (created) {
    return (
      <div className="result-card">
        <div className="result-title">🎉 Your ritual is live!</div>
        <div className="result-msg">“{created.name}” — fee {created.fee} ETH</div>
        {created.ritual && (
          <div className="result-row">
            Ritual:&nbsp;
            <a href={`https://basescan.org/address/${created.ritual}`} target="_blank" rel="noreferrer">
              {created.ritual.slice(0, 10)}…{created.ritual.slice(-6)}
            </a>
          </div>
        )}
        <div className="result-row">
          Tx:&nbsp;
          <a href={`https://basescan.org/tx/${created.hash}`} target="_blank" rel="noreferrer">
            {created.hash.slice(0, 10)}…{created.hash.slice(-6)}
          </a>
        </div>
        <div className="share-row">
          <a className="share-btn" href="#/browse">
            Browse all rituals
          </a>
          <button
            className="share-btn"
            onClick={() => {
              setCreated(null);
              setName("");
            }}
          >
            Create another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="form-card">
      {!factoryLive && (
        <div className="page-note">
          The ritual factory is being deployed — creating your own ritual
          opens right after the stage-3 deploy. The form below is a preview.
        </div>
      )}
      <label className="form-label">
        Ritual name
        <input
          className="form-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. GM Ritual — My Squad"
          maxLength={64}
          disabled={!factoryLive}
        />
      </label>
      <label className="form-label">
        Fee per ritual (ETH)
        <input
          className="form-input"
          value={feeEth}
          onChange={(e) => setFeeEth(e.target.value)}
          placeholder="0.00000033"
          inputMode="decimal"
          disabled={!factoryLive}
        />
        <span className="form-hint">
          Default {formatEther(DEFAULT_FEE_WEI)} ETH — cheaper than your morning coffee.
          0 = free ritual.
        </span>
      </label>
      <label className="form-label">
        Collector (receives the fees)
        <input
          className="form-input"
          value={collector}
          onChange={(e) => setCollector(e.target.value)}
          placeholder={address || "0x…"}
          disabled={!factoryLive}
        />
        <span className="form-hint">Defaults to your connected wallet if left empty.</span>
      </label>
      {error && <div className="error-line">⚠️ {error}</div>}
      <button className="btn gm form-submit" onClick={create} disabled={!factoryLive || isPending}>
        {isPending ? "Deploying…" : "Deploy my ritual"}
      </button>
      <div className="form-hint" style={{ marginTop: 10 }}>
        Deploy costs gas only (a few cents on Base). No factory fee at launch.
      </div>
    </div>
  );
}
