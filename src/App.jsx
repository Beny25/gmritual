import "./styles/App.css";
import ConnectWallet from "./components/ConnectWallet";
import RitualButtons from "./components/RitualButtons";
import RitualFeed from "./components/RitualFeed";
import CreateRitual from "./components/CreateRitual";
import BrowseRituals from "./components/BrowseRituals";
import { OG_CONTRACT, FACTORY_ADDRESS } from "./logic/contract";
import { useEffect, useState } from "react";

// Tiny hash router — no new dependency: #/ (home) | #/create | #/browse
function useRoute() {
  const read = () => {
    const h = window.location.hash.replace(/^#\/?/, "");
    return h === "create" || h === "browse" ? h : "home";
  };
  const [route, setRoute] = useState(read());
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  const [feedRefresh, setFeedRefresh] = useState(0);
  const [recentCount, setRecentCount] = useState(null);

  return (
    <>
      <div className="wrap">
        <img
          src="/tavern-banner.jpg"
          alt="GM Ritual tavern banner — two white dice with Base-blue faces, lantern and gold coins"
          className="hero-banner"
        />

        <div className="humor">
          This ritual costs only <strong>0.00000033 ETH</strong>.<br />
          Cheaper than your morning coffee, but blessed by onchain gods
        </div>

        <h1>GM Ritual</h1>
        <div className="sub">Connect → Choose Ritual → Confirm TX</div>

        <nav className="nav">
          <a href="#/" className={route === "home" ? "nav-link active" : "nav-link"}>
            Ritual
          </a>
          <a href="#/create" className={route === "create" ? "nav-link active" : "nav-link"}>
            Create My Ritual
          </a>
          <a href="#/browse" className={route === "browse" ? "nav-link active" : "nav-link"}>
            Browse Rituals
          </a>
        </nav>

        {route === "home" && (
          <>
            <div className="stats">
              <div className="stat">
                <div className="stat-num">{recentCount === null ? "…" : recentCount}</div>
                <div className="stat-label">recent rituals</div>
              </div>
              <div className="stat">
                <div className="stat-num">0.00000033</div>
                <div className="stat-label">ETH per ritual</div>
              </div>
              <div className="stat">
                <div className="stat-num">{FACTORY_ADDRESS ? "Live" : "Soon"}</div>
                <div className="stat-label">ritual factory</div>
              </div>
            </div>

            <div className="card">
              <ConnectWallet />
              <RitualButtons onRitualDone={() => setFeedRefresh((n) => n + 1)} />
            </div>

            <RitualFeed key={feedRefresh} onCount={setRecentCount} />
          </>
        )}

        {route === "create" && (
          <>
            <h2 className="page-title">Create My Ritual</h2>
            <p className="page-sub">
              Deploy your own ritual contract. Same fixed code, your name, your fee, your collector.
            </p>
            <CreateRitual />
          </>
        )}

        {route === "browse" && (
          <>
            <h2 className="page-title">Browse Rituals</h2>
            <p className="page-sub">Rituals created by the community — GM on any of them.</p>
            <BrowseRituals />
          </>
        )}
      </div>

      <footer className="footer">
        <div className="footer-title">
          Built with love by <strong>Bandit Squad</strong>
        </div>

        <div>
          OG Contract:&nbsp;
          <a href={`https://basescan.org/address/${OG_CONTRACT}`} target="_blank" rel="noreferrer">
            Ritual Contract
          </a>
          {FACTORY_ADDRESS && (
            <>
              &nbsp;•&nbsp;Factory:&nbsp;
              <a href={`https://basescan.org/address/${FACTORY_ADDRESS}`} target="_blank" rel="noreferrer">
                GMRitualFactory
              </a>
            </>
          )}
        </div>

        <div className="footer-follow">
          👉 Follow us:&nbsp;
          <a href="https://farcaster.xyz/banditi" target="_blank" rel="noreferrer">Farcaster</a>
          &nbsp;•&nbsp;
          <a href="https://x.com/alidepok1" target="_blank" rel="noreferrer">X (Twitter)</a>
          &nbsp;•&nbsp;
          <a href="https://github.com/Beny25" target="_blank" rel="noreferrer">GitHub</a>
        </div>

        <div className="footer-copy">© 2025 GM Ritual Dashboard • On Base</div>
      </footer>
    </>
  );
}
