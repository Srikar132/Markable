import { LogOut, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import Avatar from "@/components/Avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";

/** Avatar with a menu (account, sign out) when signed in. With `showSignIn`, signed-out visitors get a Sign in button. */
const UserButton = ({ showSignIn = false }: { showSignIn?: boolean }) => {
  const { user, signOut, openSignIn } = useAuth();

  if (user) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account menu for ${user.name}`}
          title={user.name}
          className="shrink-0 rounded-full ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Avatar user={user} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuLabel className="max-w-60">
            <span className="block truncate">{user.name}</span>
            <span className="block truncate font-normal text-muted-foreground">{user.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/account">
              <UserRound className="h-4 w-4 text-muted-foreground" />
              Account
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOut className="h-4 w-4 text-muted-foreground" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
