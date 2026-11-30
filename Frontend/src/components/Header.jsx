export default function Header({ user, route }) {
  const active = (name) => route === name || (name === "workers" && (route.startsWith("worker/") || route === "catalog"));
  return <header className="topbar">
    <a className="brand" href="#home" aria-label="WorkSpot home"><img className="brand-mark" src="/workspot-logo.png" alt="WorkSpot" /></a>
    <button className="location-pill" type="button" onClick={() => { const place = window.prompt("Enter your city or locality", "Bengaluru, KA"); if (place) sessionStorage.setItem("workspot.location", place); }}>⌖ <span>{sessionStorage.getItem("workspot.location") || "Bengaluru, KA"}</span>⌄</button>
    <button className="header-favorite" aria-label="Open favorite workers" onClick={() => { location.hash = user ? "#favorites" : "#login"; }}>♡</button>
    <nav aria-label="Main navigation">
      <a href="#home" className={active("home") ? "active" : ""}>⌂ <span>Home</span></a>
      <a href="#my-work" className={active("my-work") ? "active" : ""}>♧ <span>My Work</span></a>
      <a href="#bookings" className={active("bookings") ? "active" : ""}>▦ <span>Bookings</span></a>
      <a href="#profile" className={active("profile") ? "active" : ""}>♙ <span>Profile</span></a>
      <a href="#help" className={active("help") ? "active" : ""}>ⓘ <span>Help</span></a>
    </nav>
    <div className="top-actions"><button className="top-icon" onClick={() => { location.hash = "#workers"; }} aria-label="Search workers">⌕</button><button className="top-icon notification-icon" onClick={() => { location.hash = user ? "#bookings" : "#login"; }} aria-label="Notifications">♧<i /></button><button className="account-nav" onClick={() => { location.hash = user ? "#profile" : "#login"; }} aria-label={user ? "Open profile" : "Sign in"}>{user ? user.name?.[0]?.toUpperCase() : "♙"}</button></div>
  </header>;
}
