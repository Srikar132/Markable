import Avatar from "@/components/Avatar";
import { useAuth } from "@/lib/auth";

/** Avatar that opens the dashboard when signed in. With `showSignIn`, signed-out visitors get a Sign in button. */
const UserButton = ({ showSignIn = false }: { showSignIn?: boolean }) => {
  const { user, openDashboard, openSignIn } = useAuth();

  if (user) {
    return (
      <button
        type="button"
        onClick={openDashboard}
        aria-label={`Open dashboard for ${user.name}`}
        title={user.name}
        className="shrink-0 rounded-full ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Avatar user={user} />
      </button>
    );
  }
  if (!showSignIn) return null;
  return (
    <button
      type="button"
      onClick={openSignIn}
      className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
    >
      Sign in
    </button>
  );
};

export default UserButton;
