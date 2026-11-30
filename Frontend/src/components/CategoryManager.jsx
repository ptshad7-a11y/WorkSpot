import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";

export default function CategoryManager({ notify }) {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await api(`/api/admin/categories?q=${encodeURIComponent(query)}&page=${page}&limit=10`);
      setItems(result.items); setPages(result.pages); setPage(result.page); setError("");
    } catch (problem) { setError(problem.message); }
  }, [query, page]);

  useEffect(() => { load(); }, [load]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      if (editing) await api(`/api/admin/categories/${encodeURIComponent(editing.id)}`, "PATCH", data);
      else await api("/api/admin/categories", "POST", data);
      setEditing(null); form.reset(); await load(); notify("Category saved.");
    } catch (problem) { setError(problem.message); }
  }

  async function remove(category) {
    if (!window.confirm(`Soft-delete ${category.name}? Products in this category will be unpublished.`)) return;
    try { await api(`/api/admin/categories/${encodeURIComponent(category.id)}`, "DELETE", {}); await load(); notify("Category archived."); }
    catch (problem) { setError(problem.message); }
  }

  async function toggleSuspension(category) {
    const action = category.suspended ? "restore" : "suspend";
    if (!window.confirm(`${action === "suspend" ? "Suspend" : "Restore"} ${category.name}? Products in a suspended category will be hidden from customers.`)) return;
    try { await api(`/api/admin/categories/${encodeURIComponent(category.id)}`, "PATCH", { name: category.name, description: category.description || "", suspended: !category.suspended }); await load(); notify(`Category ${action === "suspend" ? "suspended" : "restored"}.`); }
    catch (problem) { setError(problem.message); }
  }

  return <div className="admin-catalog-layout">
    <section className="catalog-admin-form panel">
      <h2>{editing ? "Edit category" : "Add category"}</h2>
      <form onSubmit={save}>
        <div className="field"><label htmlFor="category-name">Name</label><input id="category-name" name="name" required minLength="2" maxLength="80" defaultValue={editing?.name || ""} key={editing?.id || "new-category"} /></div>
        <div className="field"><label htmlFor="category-description">Description</label><textarea id="category-description" name="description" maxLength="300" defaultValue={editing?.description || ""} key={`${editing?.id || "new"}-description`} /></div>
        <button className="btn btn-orange">{editing ? "Save changes" : "Create category"}</button>
        {editing && <button type="button" className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>}
      </form>
    </section>
    <section className="list-card panel">
      <div className="list-head"><h2>Categories</h2><div className="search-box"><input aria-label="Search categories" placeholder="Search categories…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /><button type="button" onClick={() => { setQuery(""); setPage(1); }}>Clear</button></div></div>
      {error && <p className="form-error">{error}</p>}
      <div className="catalog-admin-list">{items.map((category) => <article className="catalog-admin-row" key={category.id}><div><strong>{category.name} {category.suspended && <span className="booking-status">Suspended</span>}</strong><p>{category.description || "No description"}</p><small>Created {new Date(category.createdAt).toLocaleDateString()}</small></div><div><button className="text-link" onClick={() => setEditing(category)}>Edit</button><button className="text-link" onClick={() => toggleSuspension(category)}>{category.suspended ? "Restore" : "Suspend"}</button><button className="remove-link" onClick={() => remove(category)}>Delete</button></div></article>)}{items.length === 0 && <p className="catalog-empty">No active categories.</p>}</div>
      <div className="catalog-pagination"><button className="btn btn-light" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
    </section>
  </div>;
}
