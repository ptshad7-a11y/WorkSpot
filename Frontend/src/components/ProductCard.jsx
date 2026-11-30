export default function ProductCard({ product, wished, onWishlist, onAdd }) {
  return (
    <article className="product-card">
      <a className="product-image-link" href={`#product/${product.id}`}>
        {product.images?.[0] ? <img src={product.images[0]} alt={product.name} /> : <span className="product-placeholder">{product.name.slice(0, 1)}</span>}
      </a>
      <button className={`wishlist-toggle ${wished ? "is-wished" : ""}`} onClick={() => onWishlist(product)} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}>{wished ? "♥" : "♡"}</button>
      <div className="product-card-info">
        <span className="product-category">{product.categoryName}</span>
        <a className="product-title" href={`#product/${product.id}`}>{product.name}</a>
        <div className="price-line"><strong>₹{Number(product.price).toFixed(2)}</strong>{product.compareAtPrice > product.price && <del>₹{Number(product.compareAtPrice).toFixed(2)}</del>}</div>
        <button className="btn btn-dark add-cart-button" onClick={() => onAdd(product)} disabled={product.stock < 1}>{product.stock > 0 ? "Add to cart" : "Unavailable"}</button>
      </div>
    </article>
  );
}
