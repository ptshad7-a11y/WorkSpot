import { useCallback, useEffect, useState } from "react";
import WorkerCard from "../components/WorkerCard.jsx";
import { api } from "../lib/api.js";

export default function FavoritesPage({ user, notify }) {
  const [saved, setSaved] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const { workerIds } = await api("/api/favorites/workers");
      if (!workerIds.length) { setSaved([]); return; }
      const result = await api(`/api/workers?ids=${encodeURIComponent(workerIds.join(","))}&limit=50`);
      setSaved(result.items); setError("");
    } catch (problem) { setError(problem.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);
  async function remove(worker) {
    try { await api(`/api/favorites/workers/${encodeURIComponent(worker.id)}`, "DELETE"); setSaved((list) => list.filter((item) => item.id !== worker.id)); notify("Removed from favorites."); }
    catch (problem) { setError(problem.message); }
  }
  if (!user) return <section className="market-empty"><h1>Sign in to view favorites</h1><a className="btn btn-orange" href="#login">Sign in</a></section>;
  return <section className="workers-page"><div className="workers-heading"><h1>Favorite workers</h1><p>Workers you saved to your account.</p></div>{error && <p className="form-error">{error}</p>}{loading ? <p>Loading…</p> : saved.length ? <div className="worker-grid">{saved.map((worker) => <WorkerCard key={worker.id} worker={worker} user favored onFavorite={remove} onBook={(item) => { location.hash = `#book/${item.id}`; }} />)}</div> : <section className="market-empty"><h2>No favorite workers yet</h2><p>Save a worker from their card or profile to find them here.</p><a className="btn btn-dark" href="#workers">Browse workers</a></section>}</section>;
}
