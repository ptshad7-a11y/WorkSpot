import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";

export default function BookingsPage({ user, notify }) {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { const result = await api("/api/bookings"); setBookings(result.bookings); setError(""); }
    catch (problem) { setError(problem.message); }
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);
  async function cancel(booking) {
    if (!window.confirm(`Cancel the request for ${booking.workerName}?`)) return;
    try { await api(`/api/bookings/${encodeURIComponent(booking.id)}`, "PATCH", { status: "Cancelled" }); await load(); notify("Booking cancelled."); }
    catch (problem) { setError(problem.message); }
  }
  if (!user) return <section className="market-empty"><h1>Sign in to view your bookings</h1><p>Your service requests will be saved to your account.</p><a className="btn btn-orange" href="#login">Sign in</a></section>;
  return <section className="bookings-page"><div className="bookings-heading"><div><span className="auth-kicker">YOUR SERVICE REQUESTS</span><h1>Bookings</h1><p>Track your upcoming and recent service visits.</p></div><a className="btn btn-orange" href="#workers">Find a worker</a></div>{error && <p className="form-error">{error}</p>}{bookings.length ? <div className="booking-list">{bookings.map((booking) => <article className="market-panel booking-history-card" key={booking.id}><div className="service-icon">{booking.service === "Electrical" ? "⚡" : "🛠"}</div><div><h2>{booking.service} service request</h2><p>Worker: {booking.workerName} · {booking.locality}</p><small>{booking.date} · Submitted {new Date(booking.createdAt).toLocaleDateString()}</small><p>{booking.description}</p></div><div><span className="booking-status">{booking.status}</span>{["Requested", "Accepted"].includes(booking.status) && <button className="remove-link" onClick={() => cancel(booking)}>Cancel request</button>}</div></article>)}</div> : <div className="market-empty"><h2>No bookings yet</h2><p>Your service requests will appear here after you book a worker.</p><a className="btn btn-dark" href="#workers">Explore workers</a></div>}</section>;
}
