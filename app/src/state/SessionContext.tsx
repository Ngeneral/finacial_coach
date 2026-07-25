import React, { createContext, useContext, useState, useCallback } from "react";
import { api } from "../api/client";

interface SessionState {
  userId: string;
  profileSummary: any | null;
  refreshProfile: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

/**
 * MVP session: a single demo userId. A real build swaps this for real auth,
 * but every screen already reads/writes through this context so that swap
 * touches one file.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [userId] = useState("demo-user");
  const [profileSummary, setProfileSummary] = useState<any | null>(null);

  const refreshProfile = useCallback(async () => {
    try {
      const summary = await api.getProfileSummary(userId);
      setProfileSummary(summary);
    } catch {
      // Server not reachable yet (e.g. before any account is linked) — leave stale/null.
    }
  }, [userId]);

  return (
    <SessionContext.Provider value={{ userId, profileSummary, refreshProfile }}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
