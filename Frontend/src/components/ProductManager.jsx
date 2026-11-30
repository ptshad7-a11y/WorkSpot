import { useCallback, useEffect, useState } from "react";
import ImageUploader from "./ImageUploader.jsx";
import { api } from "../lib/api.js";

const blankProduct = { name: "", description: "", price: "", compareAtPrice: "", categoryId: "", stock: "0", published: false, blocked: false, highlightsText: "", images: [] };

export default function ProductManager({ notify }) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [form, setForm] = useState(blankProduct);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api(`/api/admin/products?q=${encodeURIComponent(query)}&page=${page}&limit=10`);
      setItems(result.items); setPages(result.pages); setPage(result.page); setError("");
    } catch (problem) { setError(problem.message); }
  }, [query, page]);

  useEffect(() => {
    load();
    api("/api/categories").then((result) => setCategories(result.categories)).catch((problem) => setError(problem.message));
  }, [load]);

  function edit(product) {
    setEditingId(product.id);
    setForm({ ...product, price: String(product.price), compareAtPrice: product.compareAtPrice == null ? "" : String(product.compareAtPrice), stock: String(product.stock), highlightsText: (product.highlights || []).join("\n"), images: product.images || [] });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() { setEditingId(null); setForm(blankProduct); setError(""); }

  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const newImages = form.images.filter((image) => image.startsWith("data:image/"));
      let uploadedImages = [];
      if (newImages.length) uploadedImages = (await api("/api/admin/products/images", "POST", { images: newImages })).images;
      const images = form.images.map((image) => image.startsWith("data:image/") ? uploadedImages.shift() : image);
      const data = {
        name: form.name, description: form.description, price: Number(form.price),
        compareAtPrice: form.compareAtPrice === "" ? null : Number(form.compareAtPrice),
        categoryId: form.categoryId, stock: Number(form.stock), published: Boolean(form.published), blocked: Boolean(form.blocked),
        images, highlights: form.highlightsText.split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 10),
      };
      if (editingId) await api(`/api/admin/products/${encodeURIComponent(editingId)}`, "PATCH", data);
      else await api("/api/admin/products", "POST", data);
      reset(); await load(); notify("Product saved.");
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  async function remove(product) {
    if (!window.confirm(`Soft-delete ${product.name}? It will disappear from the store.`)) return;
    try { await api(`/api/admin/products/${encodeURIComponent(product.id)}`, "DELETE", {}); await load(); notify("Product archived."); }
    catch (problem) { setError(problem.message); }
  }

  return <div className="product-manager">
    <section className="panel product-editor">
      <div className="catalog-heading"><div><h2>{editingId ? "Edit product" : "Add product"}</h2><p>Products marked as published appear in the customer store.</p></div>{editingId && <button type="button" className="btn btn-light" onClick={reset}>New product</button>}</div>
      <form className="product-editor-grid" onSubmit={save}>
        <div className="product-editor-fields">
          <div className="field"><label htmlFor="product-name">Product name</label><input id="product-name" value={form.name} required minLength="2" maxLength="120" onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
          <div className="field"><label htmlFor="product-description">Description</label><textarea id="product-description" rows="4" maxLength="3000" value={form.description} required onChange={(event) => setForm({ ...form, description: event.target.value })} /></div>
          <div className="form-row">
            <div className="field"><label htmlFor="product-price">Price (₹)</label><input id="product-price" type="number" min="0" max="10000000" step="0.01" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></div>
            <div className="field"><label htmlFor="compare-price">Original price (optional)</label><input id="compare-price" type="number" min="0" max="10000000" step="0.01" value={form.compareAtPrice} onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="field"><label htmlFor="product-category">Category</label><select id="product-category" required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}><option value="">Choose category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
            <div className="field"><label htmlFor="product-stock">Stock quantity</label><input id="product-stock" type="number" min="0" max="1000000" step="1" required value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></div>
          </div>
          <div className="field"><label htmlFor="product-highlights">Highlights (one per line)</label><textarea id="product-highlights" rows="3" value={form.highlightsText} onChange={(event) => setForm({ ...form, highlightsText: event.target.value })} /></div>
          <label className="checkbox"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} /> Publish this product</label>
          <label className="checkbox"><input type="checkbox" checked={form.blocked} onChange={(event) => setForm({ ...form, blocked: event.target.checked })} /> Block from customer listings</label>
        </div>
        <ImageUploader images={form.images} onChange={(images) => setForm({ ...form, images })} />
        <div className="product-editor-actions">{error && <p className="form-error">{error}</p>}<button className="btn btn-orange" disabled={busy || categories.length === 0}>{busy ? "Saving…" : editingId ? "Save product" : "Create product"}</button></div>
      </form>
    </section>
    <section className="panel list-card">
      <div className="list-head"><h2>Products</h2><div className="search-box"><input aria-label="Search products" placeholder="Search products…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /><button type="button" onClick={() => { setQuery(""); setPage(1); }}>Clear</button></div></div>
      <div className="catalog-admin-list">{items.map((product) => <article className="catalog-admin-row" key={product.id}><div className="admin-product-summary">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <span className="admin-product-placeholder">□</span>}<div><strong>{product.name}</strong><p>{product.categoryName} · ₹{Number(product.price).toFixed(2)} · Stock {product.stock}</p><small>{product.blocked ? "Blocked" : product.published ? "Published" : "Draft"} · Added {new Date(product.createdAt).toLocaleDateString()}</small></div></div><div><button className="text-link" onClick={() => edit(product)}>Edit</button><button className="remove-link" onClick={() => remove(product)}>Delete</button></div></article>)}{items.length === 0 && <p className="catalog-empty">No products yet. Add your first product above.</p>}</div>
      <div className="catalog-pagination"><button className="btn btn-light" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
    </section>
  </div>;
}
