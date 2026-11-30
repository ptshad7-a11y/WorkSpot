import { useCallback, useEffect, useState } from "react";
import Header from "./components/Header.jsx";
import Footer from "./components/Footer.jsx";
import Toast from "./components/Toast.jsx";
import HomePage from "./pages/HomePage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import CatalogPage from "./pages/CatalogPage.jsx";
import ProductDetailPage from "./pages/ProductDetailPage.jsx";
import ShoppingPage from "./pages/ShoppingPage.jsx";
import AdminCatalogPage from "./pages/AdminCatalogPage.jsx";
import WorkerPage from "./pages/WorkerPage.jsx";
import WorkerProfilePage from "./pages/WorkerProfilePage.jsx";
import BookingPage from "./pages/BookingPage.jsx";
import BookingsPage from "./pages/BookingsPage.jsx";
import FavoritesPage from "./pages/FavoritesPage.jsx";
import HelpPage from "./pages/HelpPage.jsx";
import { api } from "./lib/api.js";
import "./App.css";
import "./Marketplace.css";

export default function App() {
  const [route, setRoute] = useState((location.hash.slice(1) || "home").split("?")[0]);
  const [user, setUser] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const updateRoute = () => setRoute((location.hash.slice(1) || "home").split("?")[0]);
    window.addEventListener("hashchange", updateRoute);
    api("/api/me").then((result) => setUser(result.user)).catch(() => setUser(null));
    return () => window.removeEventListener("hashchange", updateRoute);
  }, []);

  const notify = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  }, []);

  async function logout() {
    try {
      await api("/api/logout", "POST", {});
      setUser(null);
      location.hash = "#home";
      notify("You have signed out.");
    } catch (error) {
      notify(error.message);
    }
  }

  let page;
  if (["login", "register", "forgot", "reset"].includes(route)) {
    page = <AuthPage key={route} type={route} onLogin={(account) => { setUser(account); location.hash = "#profile"; notify("Signed in successfully."); }} notify={notify} />;
  } else if (route === "profile") {
    page = <ProfilePage user={user} onUpdate={setUser} onLogout={logout} notify={notify} />;
  } else if (route === "catalog") {
    page = <CatalogPage user={user} notify={notify} />;
  } else if (route === "workers") {
    page = <WorkersPage key={location.hash} notify={notify} user={user} />;
  } else if (route === "my-work") {
    page = <WorkerPage user={user} notify={notify} />;
  } else if (route.startsWith("worker/")) {
    page = <WorkerProfilePage id={route.slice("worker/".length)} notify={notify} user={user} />;
  } else if (route.startsWith("book/")) {
    page = <BookingPage id={route.slice("book/".length)} user={user} notify={notify} />;
  } else if (route === "bookings") {
    page = <BookingsPage user={user} notify={notify} />;
  } else if (route === "favorites") {
    page = <FavoritesPage user={user} notify={notify} />;
  } else if (route === "help") {
    page = <HelpPage />;
  } else if (route.startsWith("product/")) {
    page = <ProductDetailPage id={route.slice("product/".length)} user={user} notify={notify} />;
  } else if (route === "cart" || route === "wishlist") {
    page = <ShoppingPage mode={route} user={user} notify={notify} />;
  } else if (route === "admin-catalog") {
    page = <AdminCatalogPage user={user} notify={notify} />;
  } else {
    page = <HomePage user={user} />;
  }

  return <>
    <Toast message={toast} />
    <Header user={user} route={route} />
    <main>{page}</main>
    <Footer />
  </>;
}
