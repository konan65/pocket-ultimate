import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TEAMS, resolveTeamFromList } from './index';
import { parseTeamsManifest, resolveTeamsAtCommit } from './manifest';
import type { TeamConfig } from './types';

const DEFAULT_GH_OWNER = 'konan65';
const DEFAULT_GH_REPO = 'pocket-ultimate';

interface TeamsContextValue {
  teams: TeamConfig[];
  loading: boolean;
  getTeamById: (id: string) => TeamConfig;
  refreshTeams: () => Promise<void>;
  applyImmediateTeams: (
    nextTeams: TeamConfig[],
    commitSha?: string,
    owner?: string,
    repo?: string,
  ) => void;
}

const TeamsContext = createContext<TeamsContextValue>({
  teams: TEAMS,
  loading: false,
  getTeamById: (id: string) => resolveTeamFromList(id, TEAMS),
  refreshTeams: async () => {},
  applyImmediateTeams: () => {},
});

export const TeamsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [teams, setTeams] = useState<TeamConfig[]>(TEAMS);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshTeams = useCallback(async () => {
    try {
      const res = await fetch(`./teams/manifest.json?v=${Date.now()}`, {
        cache: 'no-store',
      });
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

  const applyImmediateTeams = useCallback(
    (
      nextTeams: TeamConfig[],
      commitSha?: string,
      owner: string = DEFAULT_GH_OWNER,
      repo: string = DEFAULT_GH_REPO,
    ) => {
      if (nextTeams.length === 0) return;
      const resolved = commitSha
        ? resolveTeamsAtCommit(nextTeams, owner, repo, commitSha)
        : nextTeams;
      setTeams(resolved);
    },
    [],
  );

  useEffect(() => {
    void refreshTeams();
  }, [refreshTeams]);

  const getTeamById = useCallback(
    (id: string) => resolveTeamFromList(id, teams),
    [teams],
  );

  const value = useMemo(
    () => ({ teams, loading, getTeamById, refreshTeams, applyImmediateTeams }),
    [teams, loading, getTeamById, refreshTeams, applyImmediateTeams],
  );

  return <TeamsContext.Provider value={value}>{children}</TeamsContext.Provider>;
};

export function useTeams(): TeamsContextValue {
  return useContext(TeamsContext);
}
