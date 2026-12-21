import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Coffee } from "lucide-react";
import Dashboard from "@/components/Dashboard";
import SignInDialog from "@/components/SignInDialog";
import { AuthContext, type AuthContextValue } from "@/lib/auth";
import { signInWithGoogle, signOutOnServer } from "@/lib/room";
import { loadSession, saveSession, type AuthUser } from "@/lib/session";
import { useToast } from "@/lib/toast";

/** Owns the login state, the sign-in dialog and the dashboard so any avatar or button can open them. */
const AuthProvider = ({ children }: { children: ReactNode }) => {
  const toast = useToast();
  const [user, setUser] = useState<AuthUser | null>(() => loadSession()?.user ?? null);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  const signIn = useCallback(
    async (credential: string) => {
      try {
        const session = await signInWithGoogle(credential);
        saveSession(session);
        setUser(session.user);
        setSignInOpen(false);
        toast({
          icon: <Coffee className="h-4 w-4" aria-hidden="true" />,
          title: `Welcome, ${session.user.name.split(" ")[0]}!`,
          description: "You're signed in. Grab a coffee, your sessions are safe.",
        });
      } catch (e) {
        toast({ title: "Sign-in failed", description: e instanceof Error ? e.message : "Try again." });
        throw e;
      }
    },
    [toast],
  );

  const signOut = useCallback(
    (everywhere = false) => {
      void signOutOnServer(everywhere).catch(() => undefined); // starts before the local token is cleared
      saveSession(null);
      setUser(null);
      toast({
        title: "Signed out",
        description: everywhere ? "Signed out of every device." : "See you next time.",
      });
    },
    [toast],
  );

  const sessionExpired = useCallback(() => {
    saveSession(null);
    setUser(null);
    setDashboardOpen(false);
    toast({ title: "Session expired", description: "Sign in again to continue." });
  }, [toast]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, signIn, signOut, openDashboard: () => setDashboardOpen(true), openSignIn: () => setSignInOpen(true) }),
    [user, signIn, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} onCredential={(credential) => void signIn(credential).catch(() => undefined)} />
      {user && <Dashboard open={dashboardOpen} onOpenChange={setDashboardOpen} user={user} onSignOut={signOut} onSessionExpired={sessionExpired} />}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
