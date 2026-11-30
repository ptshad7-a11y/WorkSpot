import { useState } from "react";
import { api } from "../lib/api.js";

export default function ProfilePage({ user, onUpdate, onLogout, notify }) {
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await api("/api/profile", "PATCH", Object.fromEntries(form.entries()));
      onUpdate(result.user);
      notify("Profile saved successfully.");
      setError("");
    } catch (problem) {
      setError(problem.message);
    }
  }

  if (!user) return <div className="auth-required"><h1>Sign in required</h1><a className="btn btn-orange" href="#login">Sign in</a></div>;

  return (
    <section className="profile-page page-shell">
      <div className="profile-heading"><div><span className="auth-kicker">YOUR ACCOUNT</span><h1>Profile settings</h1><p>Keep your contact details up to date.</p></div><button className="btn btn-light" onClick={onLogout}>Sign out</button></div>
      <div className="panel profile-panel">
        <div className="profile-identity"><div className="avatar">{user.name?.[0]?.toUpperCase()}</div><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
        <form className="form profile-form" onSubmit={save}>
          <div className="field"><label htmlFor="profile-name">Full name</label><input id="profile-name" name="name" defaultValue={user.name || ""} required /></div>
          <div className="field"><label htmlFor="profile-phone">Phone number</label><input id="profile-phone" name="phone" type="tel" defaultValue={user.phone || ""} /></div>
          <div className="field"><label htmlFor="profile-address">Address</label><textarea id="profile-address" name="address" defaultValue={user.address || ""} rows="3" /></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-dark" type="submit">Save changes</button>
        </form>
      </div>
    </section>
  );
}
