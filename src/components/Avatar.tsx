import { useState } from "react";
import type { AuthUser } from "@/lib/session";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/** Profile picture, falling back to initials when there is none or it fails to load. */
const Avatar = ({ user, className = "h-8 w-8 text-xs" }: { user: AuthUser; className?: string }) => {
  const [failed, setFailed] = useState(false);
  return user.picture && !failed ? (
    <img
      src={user.picture}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-full object-cover`}
    />
  ) : (
    <span aria-hidden="true" className={`${className} grid shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-foreground`}>
      {initials(user.name)}
    </span>
  );
};

export default Avatar;
