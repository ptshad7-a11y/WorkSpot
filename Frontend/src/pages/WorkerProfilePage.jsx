import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useWorker } from "../lib/useWorker.js";

export default function WorkerProfilePage({ id, notify, user }) {
  const { worker, loading } = useWorker(id);
  const [favorite, setFavorite] = useState(false);
  useEffect(() => { if (user) api("/api/favorites/workers").then((result) => setFavorite(result.workerIds.includes(id))).catch((error) => notify(error.message)); else setFavorite(false); }, [id, user, notify]);
  const [selectedDay, setSelectedDay] = useState(14);
  if (loading) return <section className="market-empty"><p>Loading worker profile…</p></section>;
  if (!worker) return <section className="market-empty"><h1>Worker not found</h1><a className="btn btn-dark" href="#workers">Browse workers</a></section>;
  const initial = worker.name.split(" ").map((part) => part[0]).slice(0, 2).join("");
  async function toggleFavorite() {
    if (!user) { location.hash = "#login"; return; }
    try { const result = favorite ? await api(`/api/favorites/workers/${encodeURIComponent(worker.id)}`, "DELETE") : await api("/api/favorites/workers", "POST", { workerId: worker.id }); setFavorite(result.workerIds.includes(worker.id)); notify(favorite ? "Removed from favorites." : "Added to favorites."); }
    catch (error) { notify(error.message); }
  }
  return <section className="profile-market-page">
    <div className="worker-profile-hero">
      <article className="worker-profile-card"><div className="worker-profile-portrait" style={{ "--portrait": worker.color }}><span>{worker.badge}</span><strong>{initial}</strong></div><div className="worker-profile-card-info"><h2>{worker.name} <span className="verified-mark">✓</span></h2><p>⌖ {worker.area}{worker.distance ? ` · ${worker.distance}` : ""}</p><p className="worker-rating">{worker.rating ? <><b>★ {worker.rating}</b> ({worker.reviews} reviews)</> : <b>New on WorkSpot</b>} · {worker.experience} yrs exp</p><div className="worker-skills">{worker.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><strong>From ₹{worker.rate}<small> /visit</small></strong><div className="worker-card-actions"><button className="btn btn-light" onClick={toggleFavorite}>{favorite ? "♥ Saved" : "♡ Add to Favorites"}</button><button className="btn btn-dark" onClick={() => location.hash = `#book/${worker.id}`}>Book Now</button></div></div></article>
      <div className="worker-credentials"><span>✓ Government Licensed (Grade A)</span><span>✓ Background Checked</span><span>⚡ Certified Professional</span><p>{worker.description || `${worker.title} serving households and businesses across Kochi.`}</p><button className="btn btn-light" onClick={() => notify("Worker report form is coming soon.")}>⚑ Report</button></div>
    </div>
    <div className="worker-detail-columns">
      <section className="market-panel availability-panel"><h2>▦ Availability Calendar</h2><p>Choose a day for your service visit.</p><div className="availability-grid">{Array.from({ length: 14 }, (_, i) => { const day = i + 11; const unavailable = [11, 12, 13, 17, 24].includes(day); return <button key={day} disabled={unavailable} className={`${day === selectedDay ? "selected" : ""} ${unavailable ? "booked" : ""}`} onClick={() => setSelectedDay(day)}><small>{["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"][i % 7]}</small><strong>{day}</strong><span>{unavailable ? "Booked" : day === 14 ? "Today" : "Available"}</span></button>; })}</div><div className="visit-options"><label><input type="radio" name="visit" /> Full Day <strong>₹1,499 / day</strong></label><label><input type="radio" name="visit" defaultChecked /> Inspection & Visit <strong>₹{worker.rate} / visit</strong></label><button className="btn btn-blue" onClick={() => location.hash = `#book/${worker.id}`}>Request Slot →</button></div></section>
      <aside className="market-panel rate-panel"><span className="auth-kicker">OFFICIAL PRICE TARIFF</span><h2>Service & Daily Rates</h2><div><span>Visit</span><strong>₹{worker.rate}<small>Per visit</small></strong></div><div><span>Full Day</span><strong>₹1,499<small>8-hour service</small></strong></div><p>✓ Rates confirmed before the work begins.</p></aside>
    </div>
    <section className="market-panel reviews-panel"><h2>Customer Ratings & Detailed Reviews</h2><div className="rating-summary"><strong>{worker.rating || "—"}<span>★★★★★</span><small>{worker.reviews} verified client ratings</small></strong><div>{[["5 Star", 92], ["4 Star", 7], ["3 Star", 1], ["2 Star", 0]].map(([label, percent]) => <div className="rating-bar" key={label}><span>{label}</span><i><b style={{ width: `${percent}%` }} /></i><small>{percent}%</small></div>)}</div></div>{["Resolved the issue quickly and clearly explained all the repair options. Very professional.", "Arrived on time, completed the work neatly, and shared a transparent price before starting."].map((review, index) => <article className="review-card" key={review}><strong>{index ? "Lakshmi Nair" : "K. V. Mohandas"} <span>Verified Customer</span></strong><small>★★★★★ · {index ? "1 month ago" : "2 weeks ago"}</small><p>“{review}”</p><span>✓ Verified Work · Helpful ({24 - index * 6})</span></article>)}</section>
  </section>;
}
