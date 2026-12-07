# GM Ritual — Bandit Squad

A daily **GM / GN / GoSleep** ritual on **Base** for **0.00000033 ETH**.
Cheaper than your morning coffee, blessed by onchain gods.

Live: **https://gmritual.vercel.app**

## What it is

- Connect wallet → pick a ritual → confirm the tx. One ritual per type per
  day (localStorage cooldown, resets 00:00 UTC).
- Every ritual pays its fee to the ritual's **collector** and emits a
  `RitualPerformed` event — the site shows a live feed of recent rituals.
- Anyone can deploy **their own ritual** via the factory (Create My Ritual
  page): same fixed code, your name, your fee, your collector.

## The bug that started the revamp

The OG contract `GMbanditV2` (`0x725Ccb4ddCB715f468b301395Dfd1b1efDb5308A`)
paid the collector with `.transfer()` — a 2300-gas stipend. Once the
collector became an EIP-7702-delegated account, every `performRitual`
reverted (the delegated receive path needs more than 2300 gas) and the
contract went dormant. The fix is one behaviour change: `.call` with full
gas + a success check. See `contracts/src/GMRitual.sol`.

## Contracts (`contracts/`, Foundry, solc 0.8.24, no optimizer)

| Contract | What it does |
|---|---|
| `GMRitual` | Fixed ritual implementation. Initializer-based (clones run no constructor). `performRitual(string)` pays via `.call`. Owner: `setFee` / `setCollector`. |
| `GMRitualFactory` | Permissionless factory. `createRitual(collector, fee, name)` deploys a cheap EIP-1167 clone, emits `RitualCreated`, records it in the registry (`ritualCount` / `getAllRituals`). Free at launch, no allowlist. |

The implementation contract locks itself in its constructor
(`_disableInitializers`), so **every** ritual — including the flagship —
is a factory clone.

### Tests

```bash
forge test   # 12 tests, all passing
```

Proves the bug and the fix: an `ExpensiveReceiver` (SSTORE in `receive()`,
>2300 gas) makes the old `.transfer()` version revert, while the fixed
`.call()` version succeeds and forwards the full fee. Also covers admin
fns, initializer once-only, factory registry + clone independence, and
fee-0 (free) rituals.

Gas (forge report): `performRitual` max ~48k, `createRitual` ~234k,
implementation deploy ~1.21M.

### Deploy (stage 3 — do not run yet)

```bash
# 1. Base Sepolia dry run
forge script script/Deploy.s.sol --rpc-url https://sepolia.base.org --broadcast --verify

# 2. Base mainnet
forge script script/Deploy.s.sol --rpc-url https://mainnet.base.org --broadcast --verify
```

Env (never commit): `PRIVATE_KEY` (deployer), `RITUAL_COLLECTOR`
(main wallet `0x4ae70118dd2cb814404daaa064dab470b7f76542`),
`RITUAL_FEE` (`330000000000` = 0.00000033 ETH).

After deploying, transfer the flagship's ownership + collector to the
main wallet (`transferOwnership` + `setCollector`), then fill in
`IMPLEMENTATION_ADDRESS` / `FACTORY_ADDRESS` in `src/logic/contract.js`.

## Frontend (React 19 + Vite 7, wagmi/viem)

```bash
npm install
npm run dev     # local dev
npm run build   # production build
npm run lint
```

Pages (tiny hash router, no router dep): `#/` Ritual · `#/create` Create My
Ritual · `#/browse` Browse Rituals.

Env: `VITE_WC_PROJECT_ID` (WalletConnect — also set it in the Vercel
project). RPC is `https://mainnet.base.org`.

Design: **"Midnight Tavern — Bandit Gold"** — charcoal `#0B0E13`, gold
`#E8B84B`, cream text, Fraunces headings + Inter body.

## Links

- Farcaster: https://farcaster.xyz/banditi
- X: https://x.com/alidepok1
- GitHub: https://github.com/Beny25
- OG contract: https://basescan.org/address/0x725Ccb4ddCB715f468b301395Dfd1b1efDb5308A
