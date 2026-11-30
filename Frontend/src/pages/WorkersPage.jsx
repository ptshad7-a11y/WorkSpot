import { useCallback, useEffect, useRef, useState } from "react";
import WorkerCard from "../components/WorkerCard.jsx";
import { api } from "../lib/api.js";
import { services } from "../lib/marketplace.js";

const PAGE_SIZE = 12;
const sortOptions = [["rating", "Top rated"], ["distance", "Nearest"], ["rate", "Lowest rate"], ["experience", "Most experienced"]];

export default function WorkersPage({ user, notify }) {
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  const [query, setQuery] = useState(params.get("q") || "");
  const [search, setSearch] = useState(query);
  const [service, setService] = useState(params.get("service") || "");
  const [sort, setSort] = useState("rating");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favoriteIds, setFavoriteIds] = useState([]);
  const firstRender = useRef(true);

  // Wait until the visitor stops typing before asking the server.
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(query.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Keep the address bar shareable (#workers?service=Plumbing) without remounting the page.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const next = new URLSearchParams();
    if (service) next.set("service", service);
    if (search) next.set("q", search);
    const text = next.toString();
    history.replaceState(null, "", text ? `#workers?${text}` : "#workers");
  }, [service, search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api(`/api/workers?q=${encodeURIComponent(search)}&service=${encodeURIComponent(service)}&sort=${sort}&page=${page}&limit=${PAGE_SIZE}`);
      setResult(data);
      if (data.page !== page) setPage(data.page);
      setError("");
    } catch (problem) { setError(problem.message); }
    finally { setLoading(false); }
  }, [search, service, sort, page]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user) { setFavoriteIds([]); return; }
    api("/api/favorites/workers").then((data) => setFavoriteIds(data.workerIds)).catch(() => setFavoriteIds([]));
  }, [user]);

  async function toggleFavorite(worker) {
    const saved = favoriteIds.includes(worker.id);
    try {
      const data = saved ? await api(`/api/favorites/workers/${encodeURIComponent(worker.id)}`, "DELETE") : await api("/api/favorites/workers", "POST", { workerId: worker.id });
      setFavoriteIds(data.workerIds);
      notify(saved ? "Removed from favorites." : "Added to favorites.");
    } catch (problem) { notify(problem.message); }
  }

  function changeService(value) { setService(value); setPage(1); }
  function clearFilters() { setQuery(""); setSearch(""); setService(""); setSort("rating"); setPage(1); }

  const { items, pages, total } = result;
  const lowerService = service.toLowerCase();
  const pageNumbers = Array.from({ length: pages }, (_, index) => index + 1).filter((number) => pages <= 7 || number === 1 || number === pages || Math.abs(number - page) <= 1);

  return <section className="workers-page">
    <div className="workers-heading"><h1>{service ? `${service} workers profile` : "Find workers near you"}</h1></div>
    <div className="workers-searchbar">
      <span>⌕</span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={service ? `Search by worker name, ${lowerService} skill, or locality (e.g. Rajesh, Kakkanad)…` : "Search by worker name, skill, or locality (e.g. Rajesh, Pipe Leak, Kakkanad)…"} aria-label="Search workers" />
      {query && <button type="button" onClick={() => setQuery("")}>Clear</button>}
      <select aria-label="Filter service" value={service} onChange={(event) => changeService(event.target.value)}><option value="">All categories</option>{services.map(([, title]) => <option key={title}>{title}</option>)}</select>
      <select aria-label="Sort workers" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>{sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    </div>
    <div className="worker-results-meta"><strong>{service || "All workers"}</strong><span>{loading ? "Loading…" : total ? `${total} worker${total === 1 ? "" : "s"} found` : "No workers found"}</span></div>
    {error && <p className="form-error">{error} <button className="remove-link" onClick={load}>Try again</button></p>}
    {loading && !items.length ? <div className="worker-grid">{Array.from({ length: 8 }, (_, index) => <div className="worker-card worker-skeleton" key={index} aria-hidden="true" />)}</div>
      : items.length ? <div className={`worker-grid ${loading ? "is-loading" : ""}`}>{items.map((worker) => <WorkerCard key={worker.id} worker={worker} user={user} favored={favoriteIds.includes(worker.id)} onFavorite={toggleFavorite} onBook={(item) => { location.hash = `#book/${item.id}`; }} />)}</div>
      : !error && <section className="market-empty"><h2>No workers match your search</h2><p>Try a different skill or locality, or choose another category.</p><button className="btn btn-light" onClick={clearFilters}>Show all workers</button></section>}
    {pages > 1 && <div className="market-pagination" role="navigation" aria-label="Pagination">
      <button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button>
      {pageNumbers.map((number, index) => <span key={number} className="page-slot">{index > 0 && number - pageNumbers[index - 1] > 1 && <em>…</em>}<button className={page === number ? "selected" : ""} aria-current={page === number ? "page" : undefined} onClick={() => setPage(number)}>{number}</button></span>)}
      <button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button>
      <button className="refresh-button" onClick={load} aria-label="Refresh results">⟳</button>
    </div>}
    <p className="worker-join-link"><a href="#my-work">Are you a worker? Add or edit your work profile →</a></p>
  </section>;
}
