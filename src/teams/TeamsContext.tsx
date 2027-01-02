import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TEAMS, resolveTeamFromList } from './registry';
import { fetchSavedTeams, fetchSiteTeams, mergeTeams } from './published';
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
    const saved = fetchSavedTeams().catch(() => null);
    // Offline o file assente: restano le squadre del codice
    const site = (await fetchSiteTeams().catch(() => null)) ?? TEAMS;
    setTeams((now) => (now === TEAMS ? site : now));
    setLoading(false);
    // Le foto approvate arrivano dal database: se non risponde si gioca con i disegni
    const db = await saved;
    if (db) setTeams(mergeTeams(db.teams, site, db.removedIds));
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
