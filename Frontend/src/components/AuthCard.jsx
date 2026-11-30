export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="auth-wrap">
      <section className="auth-content">
        <span className="auth-symbol" aria-hidden="true">♙</span>
        <h1>{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
        {children}
      </section>
    </div>
  );
}
