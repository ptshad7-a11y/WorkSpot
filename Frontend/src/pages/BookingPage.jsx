import { useState } from "react";
import { api } from "../lib/api.js";
import { useWorker } from "../lib/useWorker.js";

export default function BookingPage({ id, user, notify }) {
  const { worker, loading } = useWorker(id);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  if (loading) return <section className="market-empty"><p>Loading worker…</p></section>;
  if (!worker) return <section className="market-empty"><h1>Choose a worker first</h1><a className="btn btn-dark" href="#workers">Browse workers</a></section>;
  async function submit(event) {
    event.preventDefault();
    if (!user) { location.hash = "#login"; return; }
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true); setError("");
    try {
      await api("/api/bookings", "POST", { ...data, workerId: worker.id });
      setDone(true);
      notify("Your service request was sent.");
    } catch (problem) { setError(problem.message); }
    finally { setSaving(false); }
  }
  if (done) return <section className="booking-success market-panel"><span className="success-mark">✓</span><h1>Request sent successfully</h1><p>Your request for {worker.name} has been saved. You can find it in Bookings.</p><a href="#bookings" className="btn btn-dark">View my bookings</a></section>;
  return <section className="booking-form-page"><h1>Request a Service Worker</h1><p>Fill in your location and repair details to match with a vetted local technician.</p><form onSubmit={submit}>{error && <p className="form-error">{error}</p>}
    <section className="market-panel booking-step"><h2><b>1</b> Contact & Identity</h2><p>The technician will contact you using this verified contact line.</p><div className="booking-form-grid"><label>Full Name *<input name="customerName" defaultValue={user?.name || ""} required placeholder="e.g. Rahul Nair" /></label><label>Mobile Number *<input name="phone" defaultValue={user?.phone || ""} required placeholder="+91 98765 43210" /></label></div></section>
    <section className="market-panel booking-step"><h2><b>2</b> Service Location</h2><p>Accurate address guarantees dispatch within the estimated window.</p><label>Place / Locality *<select name="locality" required defaultValue=""><option value="" disabled>Select your area or neighborhood</option>{["Kakkanad", "Edappally", "Fort Kochi", "Kaloor", "Aluva", "Maradu", "Ernakulam South"].map((area) => <option key={area}>{area}</option>)}</select></label><label>Complete Address *<textarea name="address" rows="3" required placeholder="Flat, building, road, landmark…" /></label><small>Include building name, floor number, and a nearby landmark.</small></section>
    <section className="market-panel booking-step"><h2><b>3</b> Issue Description & Details</h2><p>Help the technician bring the right tools and materials.</p><label>Service requested<input value={`${worker.service} · ${worker.title}`} readOnly /></label><label>Describe the issue *<textarea name="description" rows="4" minLength="10" required placeholder="Describe what needs repair or service…" /></label><label>Preferred date<input name="date" type="date" required min={new Date().toISOString().slice(0, 10)} /></label></section>
    <div className="booking-submit-row"><span>Selected worker: <strong>{worker.name}</strong> · From ₹{worker.rate}/visit</span><button className="btn btn-dark" type="submit" disabled={saving}>{saving ? "Sending…" : "➤ Send Request"}</button></div>
  </form></section>;
}
