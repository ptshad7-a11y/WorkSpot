import { useEffect, useState } from "react";
import { services } from "../lib/marketplace.js";
import { api } from "../lib/api.js";

export default function HomePage({ user }) {
  const [place, setPlace] = useState("Bengaluru, KA");
  const [query, setQuery] = useState("");
  const [bookings, setBookings] = useState([]);
  useEffect(() => { if (user) api("/api/bookings").then((result) => setBookings(result.bookings.slice(0, 2))).catch(() => setBookings([])); else setBookings([]); }, [user]);
  function search(event) { event.preventDefault(); location.hash = `#workers?service=${encodeURIComponent(query)}`; }
  return <div className="home-page">
    <section className="home-hero">
      <span className="hero-badge"><i /> TRUSTED LOCAL PROFESSIONALS</span>
      <h1>Find trusted workers <em>near you</em></h1>
      <form className="worker-search" onSubmit={search}>
        <label><span>⌖</span><input aria-label="Location" value={place} onChange={(event) => setPlace(event.target.value)} placeholder="Enter your city, area or PIN code" /></label>
        <label><span>⌕</span><input aria-label="Service" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What service do you need?" /></label>
        <button className="btn btn-orange" type="submit">⌕ &nbsp;Search Workers</button>
      </form>
      <div className="popular-searches"><span>Popular searches:</span>{["AC Repair", "Deep Cleaning", "Switchboard Fix", "Pipe Leakage"].map((item) => <button type="button" key={item} onClick={() => { setQuery(item); location.hash = `#workers?service=${encodeURIComponent(item)}`; }}>{item}</button>)}</div>
    </section>
    <section className="home-services"><div className="home-section-title"><h2>Popular services</h2><a href="#workers">Explore all workers →</a></div><div className="service-grid">{services.map(([icon, title, description]) => <a className="service-card" key={title} href={`#workers?service=${encodeURIComponent(title)}`}><span>{icon}</span><strong>{title}</strong><small>{description}</small></a>)}</div></section>
    <section className="recent-bookings"><div className="home-section-title"><div><h2>Recent Bookings</h2><p>Track and manage your upcoming & recent service appointments</p></div><a href={user ? "#bookings" : "#login"}>View All Bookings ›</a></div>{bookings.length ? <div className="recent-booking-grid">{bookings.map((booking) => <article className="recent-booking-card" key={booking.id}><div className="recent-booking-main"><span className="service-icon">{booking.service === "Electrical" ? "⚡" : "🛠"}</span><div><strong>{booking.service} service</strong><small>Worker: {booking.workerName} · {booking.locality}</small></div><span className="booking-status">{booking.status}</span></div><p>◷ {booking.date} · {booking.customerName}</p><a className="btn btn-light" href="#bookings">View request</a></article>)}</div> : <div className="recent-booking-grid"><article className="recent-booking-card"><strong>{user ? "No service requests yet" : "Your bookings will appear here"}</strong><p>Send a service request to see its status and details here.</p><a className="btn btn-dark" href={user ? "#workers" : "#login"}>{user ? "Find a worker" : "Sign in"}</a></article></div>}</section>
    <section className="home-cta"><div><span className="auth-kicker">VERIFIED NEIGHBORHOOD PROFESSIONALS</span><h2>{user ? `Welcome to WorkSpot, ${user.name}` : "Your trusted local service, just around the corner."}</h2><p>Compare verified professionals and book with confidence.</p></div><a className="btn btn-blue" href="#workers">Find a Worker →</a></section>
  </div>;
}
