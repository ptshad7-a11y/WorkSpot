import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

export default function GoogleSignInButton({ onSuccess, onError }) {
  const buttonRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const [message, setMessage] = useState("");
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!clientId) {
      setMessage("Google sign-in needs a Client ID. See README.md to configure it.");
      return undefined;
    }

    let cancelled = false;
    const renderButton = () => {
      if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          try {
            const result = await api("/api/auth/google", "POST", { credential });
            onSuccessRef.current(result.user);
          } catch (error) {
            onErrorRef.current(error.message);
          }
        },
      });
      buttonRef.current.replaceChildren();
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: "standard", theme: "outline", size: "large", text: "continue_with",
        shape: "rectangular", width: Math.min(360, buttonRef.current.clientWidth || 360),
      });
    };

    let script = document.querySelector(`script[src="${GOOGLE_SCRIPT}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = GOOGLE_SCRIPT;
      script.async = true;
      script.defer = true;
      script.onload = renderButton;
      script.onerror = () => setMessage("Google sign-in could not load. Check your internet connection.");
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", renderButton, { once: true });
      renderButton();
    }
    return () => { cancelled = true; };
  }, [clientId]);

  return <div className="google-signin">{!clientId && <button className="google-placeholder" type="button" disabled><b>G</b> Continue with Google</button>}<div ref={buttonRef} />{message && <small role="status">{message}</small>}</div>;
}
