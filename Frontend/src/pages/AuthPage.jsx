import { useEffect, useState } from "react";
import AuthCard from "../components/AuthCard.jsx";
import GoogleSignInButton from "../components/GoogleSignInButton.jsx";
import { api } from "../lib/api.js";

const copy = {
  login: ["Welcome back", "Sign in to manage your WorkSpot account."],
  register: ["Create your account", "Join WorkSpot and find trusted professionals near you."],
  forgot: ["Reset your password", "Enter your email and we will help you reset your password."],
  reset: ["Choose a new password", "Enter the verification code and your new password."],
};

export default function AuthPage({ type, onLogin, notify }) {
  const [step, setStep] = useState(type === "register" ? "details" : "form");
  const [values, setValues] = useState(() => ({
    email: type === "reset" ? sessionStorage.getItem("workspot.resetEmail") || "" : "",
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [title, subtitle] = copy[type] || copy.login;

  useEffect(() => {
    if (!resendSeconds) return undefined;
    const timer = window.setInterval(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  function update(event) {
    setValues((old) => ({ ...old, [event.target.name]: event.target.value }));
  }

  async function requestRegistrationOtp() {
    await api("/api/register/request-otp", "POST", values);
    setStep("verify");
    setResendSeconds(30);
    notify(`Verification code sent to ${values.email}.`);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (type === "login") {
        const result = await api("/api/login", "POST", values);
        onLogin(result.user);
      } else if (type === "register" && step === "details") {
        await requestRegistrationOtp();
      } else if (type === "register") {
        const result = await api("/api/register", "POST", values);
        onLogin(result.user);
      } else if (type === "forgot") {
        await api("/api/password/forgot", "POST", values);
        sessionStorage.setItem("workspot.resetEmail", values.email || "");
        location.hash = "#reset";
        notify(`If the account exists, a password reset code was sent to ${values.email}.`);
      } else if (type === "reset") {
        await api("/api/password/reset", "POST", values);
        sessionStorage.removeItem("workspot.resetEmail");
        location.hash = "#login";
        notify("Password reset. Sign in with your new password.");
      }
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    try {
      await requestRegistrationOtp();
    } catch (problem) {
      setError(problem.message);
    }
  }

  async function googleLogin(user) {
    setError("");
    onLogin(user);
  }

  function googleError(message) {
    setError(message);
  }

  return (
    <AuthCard title={title} subtitle={subtitle}>
      {(type === "login" || (type === "register" && step === "details")) && <>
        <GoogleSignInButton onSuccess={googleLogin} onError={googleError} />
        <div className="auth-divider"><span>{type === "login" ? "OR SIGN IN WITH EMAIL OR PHONE" : "OR REGISTER WITH EMAIL / MOBILE"}</span></div>
      </>}
      <form className="auth-form" onSubmit={submit} onChange={update}>
        {type === "login" && <>
          <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" defaultValue={values.email || ""} required /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" defaultValue={values.password || ""} required /></div>
          <div className="auth-meta"><a href="#forgot">Forgot password?</a></div>
        </>}
        {type === "register" && <>
          <div className="field"><label htmlFor="name">Full name</label><input id="name" name="name" maxLength="100" autoComplete="name" defaultValue={values.name || ""} required /></div>
          <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" defaultValue={values.email || ""} required /></div>
          <div className="field"><label htmlFor="phone">Phone number <span>(optional)</span></label><input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={values.phone || ""} /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" minLength="10" autoComplete="new-password" defaultValue={values.password || ""} required /><small>Use at least 10 characters.</small></div>
          {step === "verify" && <div className="field"><label htmlFor="otp">Email verification code</label><input id="otp" name="otp" inputMode="numeric" maxLength="6" defaultValue={values.otp || ""} required /><small>Check your inbox and spam folder. The code expires in 5 minutes.</small></div>}
          {step === "verify" && <div className="auth-meta"><button type="button" disabled={busy || resendSeconds > 0} onClick={resendCode}>{resendSeconds ? `Resend in ${resendSeconds}s` : "Resend code"}</button></div>}
        </>}
        {type === "forgot" && <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" defaultValue={values.email || ""} required /></div>}
        {type === "reset" && <>
          <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" defaultValue={values.email || ""} required /></div>
          <div className="field"><label htmlFor="otp">Verification code</label><input id="otp" name="otp" inputMode="numeric" maxLength="6" defaultValue={values.otp || ""} required /></div>
          <div className="field"><label htmlFor="password">New password</label><input id="password" name="password" type="password" minLength="10" autoComplete="new-password" defaultValue={values.password || ""} required /></div>
        </>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-orange auth-submit" type="submit" disabled={busy}>
          {busy ? "Please wait…" : type === "login" ? "Sign in" : type === "register" ? step === "details" ? "Send verification code" : "Verify and create account" : type === "forgot" ? "Send reset code" : "Reset password"}
        </button>
      </form>
      <p className="auth-switch">
        {type === "login" ? <>New to WorkSpot? <a href="#register">Create an account</a></> : type === "register" ? <>Already have an account? <a href="#login">Sign in</a></> : <a href="#login">Back to sign in</a>}
      </p>
    </AuthCard>
  );
}
