import { createContext, useContext } from "react";
import type { AuthUser } from "@/lib/session";

export interface AuthContextValue {
  user: AuthUser | null;
  /** Trades a Google ID token for a Markable login. Resolves once signed in. */
  signIn: (credential: string) => Promise<void>;
  /** Signs out and revokes the login on the server; `everywhere` revokes every device. */
  signOut: (everywhere?: boolean) => void;
  /** Forgets the login on this device after the server has already rejected it. */
  sessionExpired: () => void;
  /** Opens the "Sign in with Google" dialog. */
  openSignIn: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = () => {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
};
