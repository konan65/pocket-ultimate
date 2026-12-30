import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TEAMS, resolveTeamFromList } from './index';
import { parseTeamsManifest } from './manifest';
import type { TeamConfig } from './types';

interface TeamsContextValue {
  teams: TeamConfig[];
  loading: boolean;
  getTeamById: (id: string) => TeamConfig;
  refreshTeams: () => Promise<void>;
}

const TeamsContext = createContext<TeamsContextValue>({
  teams: TEAMS,
  loading: false,
  getTeamById: (id: string) => resolveTeamFromList(id, TEAMS),
  refreshTeams: async () => {},
});

export const TeamsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [teams, setTeams] = useState<TeamConfig[]>(TEAMS);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshTeams = useCallback(async () => {
    try {
      const res = await fetch('./teams/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const json: unknown = await res.json();
      const parsed = parseTeamsManifest(json);
      if (parsed && parsed.length > 0) {
        setTeams(parsed);
      }
    } catch {
      // Offline o file assente: mantiene il fallback statico TEAMS
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTeams();
  }, [refreshTeams]);

  const getTeamById = useCallback(
    (id: string) => resolveTeamFromList(id, teams),
    [teams],
  );

  const value = useMemo(
    () => ({ teams, loading, getTeamById, refreshTeams }),
    [teams, loading, getTeamById, refreshTeams],
  );

  return <TeamsContext.Provider value={value}>{children}</TeamsContext.Provider>;
};

export function useTeams(): TeamsContextValue {
  return useContext(TeamsContext);
}
