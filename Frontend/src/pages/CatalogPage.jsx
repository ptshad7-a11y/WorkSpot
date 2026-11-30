import { useCallback, useEffect, useState } from "react";
import ProductCard from "../components/ProductCard.jsx";
import { api } from "../lib/api.js";

export default function CatalogPage({ user, notify }) {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [filters, setFilters] = useState({ q: "", category: "", minPrice: "", maxPrice: "", sort: "latest" });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/categories").then((result) => setCategories(result.categories)).catch((problem) => setError(problem.message));
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "12", sort: filters.sort });
      Object.entries(filters).forEach(([key, value]) => { if (value && key !== "sort") params.set(key, value); });
      const result = await api(`/api/products?${params}`);
      setProducts(result.items);
      setPages(result.pages);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  useEffect(() => {
    if (!user) { setWishlistIds([]); return; }
    api("/api/wishlist").then((result) => setWishlistIds(result.products.map((product) => product.id))).catch(() => setWishlistIds([]));
  }, [user]);

  async function toggleWishlist(product) {
    if (!user) { location.hash = "#login"; return; }
    const wished = wishlistIds.includes(product.id);
    try {
      if (wished) await api(`/api/wishlist/items/${encodeURIComponent(product.id)}`, "DELETE");
      else await api("/api/wishlist/items", "POST", { productId: product.id });
      setWishlistIds((ids) => wished ? ids.filter((id) => id !== product.id) : [...ids, product.id]);
      notify(wished ? "Removed from wishlist." : "Added to wishlist.");
    } catch (problem) { notify(problem.message); }
  }

  async function addToCart(product) {
    if (!user) { location.hash = "#login"; return; }
    try {
      await api("/api/cart/items", "POST", { productId: product.id, quantity: 1 });
      setWishlistIds((ids) => ids.filter((id) => id !== product.id));
      notify("Added to cart.");
    } catch (problem) { notify(problem.message); }
  }

  function updateFilter(key, value) { setPage(1); setFilters((current) => ({ ...current, [key]: value })); }
  function clearFilters() { setFilters({ q: "", category: "", minPrice: "", maxPrice: "", sort: "latest" }); setPage(1); }

  return <section className="catalog-page page-shell">
    <div className="catalog-heading"><div><span className="auth-kicker">WORKSPOT STORE</span><h1>Find what you need</h1><p>Search products and explore available categories.</p></div><a className="btn btn-light" href={user ? "#cart" : "#login"}>Cart</a></div>
    <div className="catalog-toolbar">
      <input aria-label="Search products" placeholder="Search products…" value={filters.q} onChange={(event) => updateFilter("q", event.target.value)} />
      <select aria-label="Filter by category" value={filters.category} onChange={(event) => updateFilter("category", event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <input aria-label="Minimum price" type="number" min="0" placeholder="Min ₹" value={filters.minPrice} onChange={(event) => updateFilter("minPrice", event.target.value)} />
      <input aria-label="Maximum price" type="number" min="0" placeholder="Max ₹" value={filters.maxPrice} onChange={(event) => updateFilter("maxPrice", event.target.value)} />
      <select aria-label="Sort products" value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}><option value="latest">Latest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name-asc">Name: A–Z</option><option value="name-desc">Name: Z–A</option></select>
      <button className="btn btn-light" onClick={clearFilters}>Clear</button>
    </div>
    {error && <p className="form-error">{error}</p>}
    {loading ? <p className="catalog-empty">Loading products…</p> : products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} wished={wishlistIds.includes(product.id)} onWishlist={toggleWishlist} onAdd={addToCart} />)}</div> : <div className="catalog-empty"><h2>No products found</h2><p>Try changing your search or filters.</p><button className="btn btn-light" onClick={clearFilters}>Clear filters</button></div>}
    <div className="catalog-pagination"><button className="btn btn-light" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="btn btn-light" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
  </section>;
}
