/**
 * Who is signed in on this device. Only the profile is kept, to show the avatar: the login itself is an HttpOnly
 * cookie that scripts cannot read.
 */
export interface AuthUser {
  email: string;
  name: string;
  picture: string | null;
}

const KEY = "markable:profile";

try {
  localStorage.removeItem("markable:auth"); // earlier versions kept the session token here
} catch {
  // storage unavailable
}

export const loadUser = (): AuthUser | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
};

export const saveUser = (user: AuthUser | null) => {
  try {
    if (user) localStorage.setItem(KEY, JSON.stringify(user));
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the profile lasts until the page closes
  }
};
