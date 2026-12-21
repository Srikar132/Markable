/** Login session kept on this device: the API's session token plus the profile shown in the avatar. */
export interface AuthUser {
  email: string;
  name: string;
  picture: string | null;
}
interface StoredSession {
  token: string;
  user: AuthUser;
}

const KEY = "markable:auth";

export const loadSession = (): StoredSession | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
};

export const saveSession = (session: StoredSession | null) => {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the login lasts until the page closes
  }
};

export const getSessionToken = () => loadSession()?.token ?? null;
