import { useEffect, useRef, useState } from "react";
import { googleClientId } from "@/lib/google";

interface GoogleId {
  initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void;
  renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}


let scriptPromise: Promise<void> | null = null;
const loadGoogleScript = () => {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Google sign-in."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
};

/** Google's own sign-in button. Calls onCredential with a short-lived ID token (verified server-side). */
const GoogleSignIn = ({ onCredential }: { onCredential: (credential: string) => void }) => {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [error, setError] = useState("");

  useEffect(() => {
    const clientId = googleClientId;
    if (!clientId) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        const id = window.google?.accounts.id;
        if (cancelled || !id || !host.current) return;
        id.initialize({ client_id: clientId, callback: (response) => callback.current(response.credential) });
        id.renderButton(host.current, { theme: "outline", size: "large", text: "signin_with", shape: "rectangular", logo_alignment: "left", width: 280 });
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!googleClientId) {
    return <p className="text-xs text-muted-foreground">Google sign-in is not set up on this site yet.</p>;
  }
  return (
    <div>
      {/* Google renders the button in an iframe; a light colour-scheme here keeps its backing transparent on our dark page. */}
      <div ref={host} className="min-h-[44px] overflow-hidden rounded" style={{ colorScheme: "light" }} />
      {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
    </div>
  );
};

export default GoogleSignIn;
