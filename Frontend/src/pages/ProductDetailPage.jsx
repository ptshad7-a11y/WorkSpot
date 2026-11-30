import { useEffect, useState } from "react";
import ProductCard from "../components/ProductCard.jsx";
import { api } from "../lib/api.js";

export default function ProductDetailPage({ id, user, notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [imageIndex, setImageIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [wishlistIds, setWishlistIds] = useState([]);

  useEffect(() => {
    setData(null); setError(""); setImageIndex(0);
    api(`/api/products/${encodeURIComponent(id)}`).then(setData).catch((problem) => setError(problem.message));
  }, [id]);

  useEffect(() => {
    if (!user || !data?.product) { setWishlistIds([]); return; }
    api("/api/wishlist").then((result) => setWishlistIds(result.products.map((product) => product.id))).catch(() => setWishlistIds([]));
  }, [user, data]);

  async function addToCart() {
    if (!user) { location.hash = "#login"; return; }
    try {
      await api("/api/cart/items", "POST", { productId: data.product.id, quantity: 1 });
      setWishlistIds((ids) => ids.filter((id) => id !== data.product.id));
      notify("Added to cart.");
    } catch (problem) { notify(problem.message); }
  }

  async function toggleWishlist(target = data.product) {
    if (!user) { location.hash = "#login"; return; }
    const wished = wishlistIds.includes(target.id);
    try {
      if (wished) await api(`/api/wishlist/items/${encodeURIComponent(target.id)}`, "DELETE");
      else await api("/api/wishlist/items", "POST", { productId: target.id });
      setWishlistIds((ids) => wished ? ids.filter((id) => id !== target.id) : [...ids, target.id]);
      notify(wished ? "Removed from wishlist." : "Added to wishlist.");
    } catch (problem) { notify(problem.message); }
  }

  if (error) return <section className="page-shell unavailable-page"><span className="auth-kicker">PRODUCT UNAVAILABLE</span><h1>This product is no longer available</h1><p>It may be out of stock or no longer published.</p><a className="btn btn-dark" href="#catalog">Back to products</a></section>;
  if (!data) return <p className="catalog-empty">Loading product…</p>;

  const product = data.product;
  const activeImage = product.images?.[imageIndex];
  const discount = product.compareAtPrice > product.price ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;

  return <section className="product-detail page-shell">
    <div className="breadcrumbs"><a href="#home">Home</a><span>›</span><a href="#catalog">Products</a><span>›</span><span>{product.categoryName}</span><span>›</span><strong>{product.name}</strong></div>
    <div className="product-detail-grid">
      <div className="gallery">
        <button className="gallery-main" onClick={() => activeImage && setZoom(true)} aria-label="Zoom product image">{activeImage ? <img src={activeImage} alt={product.name} /> : <span className="product-placeholder">{product.name.slice(0, 1)}</span>}<span className="zoom-hint">Click to zoom</span></button>
        {!!product.images?.length && <div className="gallery-thumbnails">{product.images.map((image, index) => <button key={image} className={index === imageIndex ? "selected" : ""} onClick={() => setImageIndex(index)}><img src={image} alt={`${product.name} view ${index + 1}`} /></button>)}</div>}
      </div>
      <div className="product-details">
        <span className="product-category">{product.categoryName}</span>
        <h1>{product.name}</h1>
        <div className="detail-price"><strong>₹{Number(product.price).toFixed(2)}</strong>{product.compareAtPrice > product.price && <><del>₹{Number(product.compareAtPrice).toFixed(2)}</del><span>{discount}% off</span></>}</div>
        <p className="stock-status">{product.stock > 5 ? "In stock" : `Only ${product.stock} left in stock`}</p>
        <p className="product-description">{product.description}</p>
        {product.highlights?.length > 0 && <div className="highlights"><h2>Highlights</h2><ul>{product.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul></div>}
        <div className="product-detail-actions"><button className="btn btn-orange" onClick={addToCart}>Add to cart</button><button className={`btn btn-light ${wishlistIds.includes(product.id) ? "is-wished" : ""}`} onClick={() => toggleWishlist(product)}>{wishlistIds.includes(product.id) ? "♥ Saved" : "♡ Wishlist"}</button></div>
      </div>
    </div>
    {data.related.length > 0 && <section className="related-products"><div className="catalog-heading"><div><span className="auth-kicker">MORE TO EXPLORE</span><h2>Related products</h2></div></div><div className="product-grid">{data.related.map((item) => <ProductCard key={item.id} product={item} wished={wishlistIds.includes(item.id)} onWishlist={toggleWishlist} onAdd={async (chosen) => { if (!user) return location.hash = "#login"; try { await api("/api/cart/items", "POST", { productId: chosen.id, quantity: 1 }); setWishlistIds((ids) => ids.filter((id) => id !== chosen.id)); notify("Added to cart."); } catch (problem) { notify(problem.message); } }} />)}</div></section>}
    {zoom && activeImage && <div className="image-lightbox" role="dialog" aria-modal="true" onClick={() => setZoom(false)}><button aria-label="Close image">×</button><img src={activeImage} alt={product.name} /></div>}
  </section>;
}
