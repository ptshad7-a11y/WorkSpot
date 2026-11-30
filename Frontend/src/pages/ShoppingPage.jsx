import { useCallback, useEffect, useState } from "react";
import ProductCard from "../components/ProductCard.jsx";
import { api } from "../lib/api.js";

export default function ShoppingPage({ mode, user, notify }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [valid, setValid] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try {
      if (mode === "cart") {
        const result = await api("/api/cart");
        setItems(result.items); setTotal(result.total); setValid(result.valid);
      } else {
        const result = await api("/api/wishlist");
        setItems(result.products.map((product) => ({ product, productId: product.id, valid: product.stock > 0 })));
      }
    } catch (problem) { notify(problem.message); }
    finally { setLoading(false); }
  }, [mode, user, notify]);

  useEffect(() => { load(); }, [load]);

  async function remove(productId) {
    try {
      await api(mode === "cart" ? `/api/cart/items/${encodeURIComponent(productId)}` : `/api/wishlist/items/${encodeURIComponent(productId)}`, "DELETE");
      await load();
      notify(mode === "cart" ? "Removed from cart." : "Removed from wishlist.");
    } catch (problem) { notify(problem.message); }
  }

  async function setQuantity(item, quantity) {
    try {
      if (quantity < 1) await api(`/api/cart/items/${encodeURIComponent(item.productId)}`, "DELETE");
      else await api(`/api/cart/items/${encodeURIComponent(item.productId)}`, "PATCH", { quantity });
      await load();
    } catch (problem) { notify(problem.message); }
  }

  async function moveToCart(item) {
    try {
      await api("/api/cart/items", "POST", { productId: item.productId, quantity: 1 });
      await load();
      notify("Moved to cart and removed from wishlist.");
    } catch (problem) { notify(problem.message); }
  }

  async function validateCheckout() {
    try {
      const result = await api("/api/checkout/validate", "POST", {});
      await load();
      notify(result.message);
    } catch (problem) { notify(problem.message); }
  }

  if (!user) return <section className="catalog-empty"><h1>Sign in to view your {mode}</h1><a className="btn btn-orange" href="#login">Sign in</a></section>;
  return <section className="page-shell shopping-page">
    <div className="catalog-heading"><div><span className="auth-kicker">YOUR ACCOUNT</span><h1>{mode === "cart" ? "Shopping cart" : "Your wishlist"}</h1><p>{mode === "cart" ? "Review items and quantities before checkout." : "Products you have saved for later."}</p></div><a className="btn btn-light" href="#catalog">Continue shopping</a></div>
    {loading ? <p className="catalog-empty">Loading…</p> : items.length === 0 ? <div className="catalog-empty"><h2>{mode === "cart" ? "Your cart is empty" : "Your wishlist is empty"}</h2><p>Browse products and add items here.</p><a className="btn btn-dark" href="#catalog">Browse products</a></div> : mode === "cart" ? <>
      <div className="cart-list">{items.map((item) => <article className={`cart-row ${item.valid ? "" : "cart-invalid"}`} key={item.productId}>
        <a className="cart-image" href={item.product ? `#product/${item.productId}` : "#catalog"}>{item.product?.images?.[0] ? <img src={item.product.images[0]} alt="" /> : <span>?</span>}</a>
        <div className="cart-info"><a href={item.product ? `#product/${item.productId}` : "#catalog"}><strong>{item.product?.name || "Unavailable product"}</strong></a><span>{item.valid ? `₹${Number(item.product.price).toFixed(2)} each` : "Unavailable or stock changed. Remove this item."}</span></div>
        <div className="quantity-control"><button disabled={!item.valid} onClick={() => setQuantity(item, item.quantity - 1)} aria-label="Decrease quantity">−</button><span>{item.quantity}</span><button disabled={!item.valid || item.quantity >= Math.min(item.product?.stock || 0, 10)} onClick={() => setQuantity(item, item.quantity + 1)} aria-label="Increase quantity">+</button></div>
        <strong className="cart-line-total">₹{Number(item.lineTotal).toFixed(2)}</strong><button className="remove-link" onClick={() => remove(item.productId)}>Remove</button>
      </article>)}</div>
      <aside className="cart-summary"><h2>Order summary</h2><div><span>Items total</span><strong>₹{Number(total).toFixed(2)}</strong></div><p>Prices and stock are rechecked using current server data.</p><button className="btn btn-orange" disabled={!valid} onClick={validateCheckout}>Proceed to checkout</button>{!valid && <small>Remove unavailable items or add an available item to continue.</small>}</aside>
    </> : <div className="product-grid">{items.map((item) => <div className="wishlist-item" key={item.product.id}><ProductCard product={item.product} wished onWishlist={() => remove(item.productId)} onAdd={() => moveToCart(item)} /><button className="remove-link wishlist-remove" onClick={() => remove(item.productId)}>Remove from wishlist</button></div>)}</div>}
  </section>;
}
