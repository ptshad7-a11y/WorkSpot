export default function WorkerCard({ worker, onBook, user, favored = false, onFavorite }) {
  const initial = worker.name.split(" ").map((part) => part[0]).slice(0, 2).join("");
  const skills = worker.skills || [];
  return <article className="worker-card">
    <div className="worker-portrait" style={{ "--portrait": worker.color }}>
      {worker.photo && <img className="worker-photo" src={worker.photo} alt={worker.name} loading="lazy" />}
      <span className="worker-badge">✺ {worker.badge}</span>
      {!worker.photo && <strong>{initial}</strong>}
      <small>{worker.experience} yrs exp</small>
      {user && <button className="worker-favorite-toggle" aria-label={favored ? "Remove from favorites" : "Add to favorites"} onClick={() => onFavorite(worker)}>{favored ? "♥" : "♡"}</button>}
    </div>
    <div className="worker-card-content">
      <a className="worker-name" href={`#worker/${worker.id}`}>{worker.name} <span className="verified-mark">✓</span></a>
      <p className="worker-location">⌖ {worker.area}{worker.distance ? ` · ${worker.distance}` : ""}</p>
      <p className="worker-rating">{worker.rating ? <><b>★ {worker.rating}</b> ({worker.reviews} reviews)</> : <b>New on WorkSpot</b>} <i>·</i> {worker.experience} yrs exp</p>
      <div className="worker-skills">{skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
      <div className="worker-card-bottom"><div><small>SERVICE RATE</small><strong>From ₹{worker.rate}<em>/visit</em></strong></div><div className="worker-card-actions"><a className="btn btn-light" href={`#worker/${worker.id}`}>View Profile</a><button className="btn btn-dark" onClick={() => onBook(worker)}>Book Now</button></div></div>
    </div>
  </article>;
}
