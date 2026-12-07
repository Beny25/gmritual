import { useEffect, useState } from "react";
import { fetchRecentRituals, shortAddress, timeAgo } from "../logic/ritual";

// Recent-rituals feed: real RitualPerformed events from the flagship.
// Degrades gracefully — honest "couldn't reach Base" state if the RPC
// read fails, never a fake empty wall.
export default function RitualFeed({ onCount }) {
  const [rituals, setRituals] = useState(null); // null = loading
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchRecentRituals(20)
      .then((rows) => {
        if (!alive) return;
        setRituals(rows);
        if (onCount) onCount(rows.length);
      })
      .catch(() => {
        if (!alive) return;
        setRituals([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
    // onCount is a stable setState wrapper from the parent; refreshes
    // remount this component via key={...} instead of a refreshKey prop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="feed">
      <h2 className="feed-title">Recent rituals</h2>
      {rituals === null && <div className="feed-empty">Loading the wall…</div>}
      {rituals !== null && rituals.length === 0 && (
        <div className="feed-empty">
          {failed
            ? "Couldn't reach Base right now — try refreshing."
            : "No rituals yet today — be the first."}
        </div>
      )}
      {rituals !== null &&
        rituals.map((r) => (
          <div className="feed-item" key={`${r.txHash}-${r.blockNumber}`}>
            <span className="feed-user">{shortAddress(r.user)}</span>
            <span className="feed-msg">{r.message}</span>
            <a
              className="feed-time"
              href={`https://basescan.org/tx/${r.txHash}`}
              target="_blank"
              rel="noreferrer"
              title="View on BaseScan"
            >
              {timeAgo(r.timestamp)}
            </a>
          </div>
        ))}
    </div>
  );
}
