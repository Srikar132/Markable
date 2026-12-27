import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Coffee } from "lucide-react";
import SignInDialog from "@/components/SignInDialog";
import { AuthContext, type AuthContextValue } from "@/lib/auth";
import { RoomError, signInWithGoogle, signOutOnServer } from "@/lib/room";
import { loadUser, saveUser, type AuthUser } from "@/lib/session";
import { useToast } from "@/lib/toast";

/** Owns the login state and the sign-in dialog so any avatar or button can use them. */
const AuthProvider = ({ children }: { children: ReactNode }) => {
  const toast = useToast();
  const [user, setUser] = useState<AuthUser | null>(loadUser);
  const [signInOpen, setSignInOpen] = useState(false);

  const signIn = useCallback(
    async (credential: string) => {
      try {
        const signedIn = await signInWithGoogle(credential);
        saveUser(signedIn);
        setUser(signedIn);
        setSignInOpen(false);
        toast({
          icon: <Coffee className="h-4 w-4" aria-hidden="true" />,
          title: `Welcome, ${signedIn.name.split(" ")[0]}!`,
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
    async (everywhere = false) => {
      // Only the server can remove the HttpOnly cookie, so a failed request leaves this device signed in.
      try {
        await signOutOnServer(everywhere);
      } catch (e) {
        if (e instanceof RoomError && e.status === 401) {
          // The login had already ended, so nothing was revoked on other devices.
          saveUser(null);
          setUser(null);
          toast({ title: "Not signed out everywhere", description: e.message });
          return;
        }
        toast({ title: "Sign-out failed", description: "You're still signed in. Check your connection and try again." });
        return;
      }
      saveUser(null);
      setUser(null);
      toast({
        title: "Signed out",
        description: everywhere ? "Signed out of every device. AI keys removed." : "See you next time.",
      });
    },
    [toast],
  );

  const sessionExpired = useCallback(() => {
    saveUser(null);
    setUser(null);
    toast({ title: "Session expired", description: "Sign in again to continue." });
  }, [toast]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, signIn, signOut, sessionExpired, openSignIn: () => setSignInOpen(true) }),
    [user, signIn, signOut, sessionExpired],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} onCredential={(credential) => void signIn(credential).catch(() => undefined)} />
    </AuthContext.Provider>
  );
};

export default AuthProvider;
