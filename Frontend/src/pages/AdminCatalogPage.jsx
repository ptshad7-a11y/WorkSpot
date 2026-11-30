import { useState } from "react";
import CategoryManager from "../components/CategoryManager.jsx";
import ProductManager from "../components/ProductManager.jsx";
import BookingManager from "../components/BookingManager.jsx";

export default function AdminCatalogPage({ user, notify }) {
  const [tab, setTab] = useState("products");
  if (!user) return <section className="catalog-empty"><h1>Administrator sign in required</h1><a className="btn btn-orange" href="#login">Sign in</a></section>;
  if (user.role !== "admin") return <section className="catalog-empty"><h1>Access denied</h1><p>Only administrators can manage the catalog.</p></section>;
  return <section className="admin-catalog-page page-shell">
    <div className="catalog-heading"><div><span className="auth-kicker">WORKSPOT ADMIN</span><h1>Catalog management</h1><p>Create categories and products for the customer store.</p></div><a className="btn btn-light" href="/admin.html">Manage customer accounts</a></div>
    <div className="admin-catalog-tabs" role="tablist"><button className={tab === "products" ? "active" : ""} onClick={() => setTab("products")}>Products</button><button className={tab === "categories" ? "active" : ""} onClick={() => setTab("categories")}>Categories</button><button className={tab === "bookings" ? "active" : ""} onClick={() => setTab("bookings")}>Bookings</button></div>
    {tab === "products" ? <ProductManager notify={notify} /> : tab === "categories" ? <CategoryManager notify={notify} /> : <BookingManager notify={notify} />}
  </section>;
}
