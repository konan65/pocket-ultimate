import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  ImagePlus,
  Inbox,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST, getCardName } from '../engine/cards';
import type { CardTypeId } from '../engine/types';
import {
  clearSavedAdminSession,
  commitProxyAdminChanges,
  completeAdmin2FASetup,
  fetchAuthStatus,
  fetchProxyBranchManifest,
  loadSavedAdminSession,
  loginAdminGoogle,
  loginAdminPassword,
  logoutAllAdminDevices,
  saveAdminSession,
  verifyProxyAdminSession,
  type AdminSessionProvider,
  type AuthStatusResponse,
} from '../admin/authApi';
import {
  GITHUB_OWNER,
  GITHUB_REPO,
  buildCardPhotoRepoPath,
  buildTeamLogoRepoPath,
  commitAdminChanges,
  fetchBranchManifest,
  getRawGithubImageUrl,
  publicPathToRepoPath,
  repoPathToPublicPath,
  verifyAdminToken,
  type AdminAuthSession,
  type StagedUpload,
} from '../admin/githubApi';
import { cartoonizeImageUrl, formatBytes, processTeamLogo, type ProcessedImage } from '../admin/imageProcessor';
import { cardPictureUrl, isCardArtReady } from '../art/cardArt';
import { getCast } from '../art/casts';
import { toKit } from '../art/paint';
import { deleteInboxSubmissionsBatch } from '../admin/inboxApi';
import {
  countTeamCustomCards,
  normalizeCardArtEntries,
  resolveCardArt,
  useTeams,
  type CardPhotoEntry,
  type TeamConfig,
  type TeamDivision,
} from '../teams';
import { AllowedAdminsPanel } from './admin/AllowedAdminsPanel';
import { GoogleSignInButton } from './admin/GoogleSignInButton';
import { InboxPanel, type ApprovedSubmissionPayload } from './admin/InboxPanel';
import { NewTeamModal } from './admin/NewTeamModal';
import { PhotoUploadModal } from './admin/PhotoUploadModal';
import { PaintedCard } from './PaintedCard';

const TOKEN_STORAGE_KEY = 'pu_admin_gh_token';
const ALL_DIVISIONS: TeamDivision[] = ['Open', 'Women', 'Mixed'];

interface AdminPageProps {
  onExit: () => void;
}

interface PendingUploadEntry extends StagedUpload {
  publicPath: string;
  dataUrl: string;
  sizeBytes: number;
}

interface UploadModalTarget {
  teamId: string;
  teamName: string;
  cardId: CardTypeId;
  cardName: string;
  deck: 'offense' | 'defense';
}

interface LightboxState {
  src: string;
  fallbackSrc?: string;
  title: string;
  subtitle?: string;
  playerName?: string;
  isLogo?: boolean;
}

/** The drawing used when a team has no photo, as a picture for the enlarged view */
function getDrawingUrl(cardId: CardTypeId, team: TeamConfig): string {
  return isCardArtReady(getCast(team.id)) ? cardPictureUrl(cardId, toKit(team), getCast(team.id)) : `./cards/default/${cardId}.jpg`;
}

const ALL_CARDS = [
  ...ALL_OFFENSE_CARD_LIST.map((c) => ({ ...c, deck: 'offense' as const })),
  ...ALL_DEFENSE_CARD_LIST.map((c) => ({ ...c, deck: 'defense' as const })),
];

function cloneTeams(teams: TeamConfig[]): TeamConfig[] {
  return teams.map((t) => ({
    ...t,
    divisions: [...t.divisions],
    colors: { ...t.colors },
    ...(t.mixFromTeamIds ? { mixFromTeamIds: [...t.mixFromTeamIds] } : {}),
    ...(t.cardArt
      ? {
          cardArt: Object.fromEntries(
            Object.entries(t.cardArt).map(([k, v]) => [
              k,
              normalizeCardArtEntries(v).map((e) => ({ ...e })),
            ]),
          ),
        }
      : {}),
  }));
}

function getDefaultBranch(branches: string[], fallback: string): string {
  if (branches.includes(fallback)) return fallback;
  if (branches.includes('main')) return 'main';
  return branches[0] ?? 'main';
}

export const AdminPage: React.FC<AdminPageProps> = ({ onExit }) => {
  const { applyImmediateTeams } = useTeams();

  // Auth state: primary Password+2FA session (30d in localStorage) + legacy PAT fallback (sessionStorage)
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authMode, setAuthMode] = useState<'session' | 'pat'>('session');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpInput, setTotpInput] = useState('');
  const [needs2faStep, setNeeds2faStep] = useState(false);
  const [setup2fa, setSetup2fa] = useState<{
    setupToken: string;
    otpauthUrl: string;
    manualSecret: string;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [secretCopied, setSecretCopied] = useState(false);
  const [showPatFallback, setShowPatFallback] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [session, setSession] = useState<AdminAuthSession | null>(null);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [sessionProvider, setSessionProvider] = useState<AdminSessionProvider | null>(null);

  useEffect(() => {
    if (!setup2fa?.otpauthUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(setup2fa.otpauthUrl, { width: 240, margin: 2 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [setup2fa]);

  // Branch & working state
  const [branch, setBranch] = useState('main');
  const [manifestExists, setManifestExists] = useState(true);
  const [loadingManifest, setLoadingManifest] = useState(false);
  const [baseSnapshot, setBaseSnapshot] = useState('[]');
  const [workingTeams, setWorkingTeams] = useState<TeamConfig[]>([]);
  const [pendingUploads, setPendingUploads] = useState<Record<string, PendingUploadEntry>>({});
  const [pendingDeletes, setPendingDeletes] = useState<string[]>([]);

  // UI state
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'cards' | 'details'>('cards');
  const [deckFilter, setDeckFilter] = useState<'all' | 'offense' | 'defense'>('all');
  const [photoFilter, setPhotoFilter] = useState<'all' | 'with' | 'without'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadTarget, setUploadTarget] = useState<UploadModalTarget | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [newTeamOpen, setNewTeamOpen] = useState(false);
  const [newTeamInitialName, setNewTeamInitialName] = useState('');
  const [adminSection, setAdminSection] = useState<'teams' | 'inbox' | 'admins'>('teams');
  const [approvedSubmissionIds, setApprovedSubmissionIds] = useState<string[]>([]);
  const [inboxPendingCount, setInboxPendingCount] = useState<number>(0);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastCommit, setLastCommit] = useState<{ sha: string; url: string; branch: string } | null>(
    null,
  );
  const [logoUploading, setLogoUploading] = useState(false);
  const [cartoonizingKey, setCartoonizingKey] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const loadBranch = useCallback(
    async (token: string, targetBranch: string, mode: 'session' | 'pat' = authMode) => {
      setLoadingManifest(true);
      setStatusError(null);
      try {
        const { teams, existsOnBranch } =
          mode === 'session'
            ? await fetchProxyBranchManifest(token, targetBranch)
            : await fetchBranchManifest(token, targetBranch);
        const cloned = cloneTeams(teams);
        setWorkingTeams(cloned);
        setBaseSnapshot(JSON.stringify(cloned));
        setManifestExists(existsOnBranch);
        setPendingUploads({});
        setPendingDeletes([]);
        setDeleteConfirmId(null);
        setCommitMessage('');
        setSelectedTeamId((prev) =>
          cloned.some((t) => t.id === prev) ? prev : (cloned[0]?.id ?? ''),
        );
      } catch (err) {
        setStatusError(
          err instanceof Error ? err.message : 'Impossibile leggere il manifest dal branch.',
        );
      } finally {
        setLoadingManifest(false);
      }
    },
    [authMode],
  );

  const enterAuthenticatedSession = useCallback(
    async (
      token: string,
      mode: 'session' | 'pat',
      verified: AdminAuthSession,
      meta?: { email?: string | null; provider?: AdminSessionProvider | null },
    ) => {
      setAuthMode(mode);
      setActiveToken(token);
      setSession(verified);
      setSessionEmail(meta?.email ?? null);
      setSessionProvider(mode === 'session' ? (meta?.provider ?? 'password_2fa') : null);
      setSetup2fa(null);
      setNeeds2faStep(false);
      setTotpInput('');
      setPasswordInput('');
      const preferred = getDefaultBranch(verified.branches, verified.defaultBranch);
      setBranch(preferred);
      await loadBranch(token, preferred, mode);
    },
    [loadBranch],
  );

  const performPatLogin = useCallback(
    async (rawToken: string, persist: boolean) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const verified = await verifyAdminToken(rawToken);
        const clean = rawToken.trim();
        if (persist) {
          window.sessionStorage.setItem(TOKEN_STORAGE_KEY, clean);
        }
        await enterAuthenticatedSession(clean, 'pat', verified);
      } catch (err) {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        setActiveToken(null);
        setSession(null);
        setAuthError(err instanceof Error ? err.message : 'Autenticazione fallita.');
      } finally {
        setAuthLoading(false);
      }
    },
    [enterAuthenticatedSession],
  );

  const performSessionResume = useCallback(
    async (
      sessionToken: string,
      meta?: { email?: string | null; provider?: AdminSessionProvider | null },
    ) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const verified = await verifyProxyAdminSession(sessionToken);
        await enterAuthenticatedSession(sessionToken, 'session', verified, meta);
      } catch {
        clearSavedAdminSession();
        setActiveToken(null);
        setSession(null);
        setSessionEmail(null);
        setSessionProvider(null);
      } finally {
        setAuthLoading(false);
      }
    },
    [enterAuthenticatedSession],
  );

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await loginAdminGoogle(credential);
        saveAdminSession(res.sessionToken, res.expiresAt, {
          email: res.email,
          provider: 'google',
        });
        const verified = await verifyProxyAdminSession(res.sessionToken);
        await enterAuthenticatedSession(res.sessionToken, 'session', verified, {
          email: res.email,
          provider: 'google',
        });
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Accesso con Google fallito.');
      } finally {
        setAuthLoading(false);
      }
    },
    [enterAuthenticatedSession],
  );

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await loginAdminPassword({
        password: passwordInput,
        totpCode: totpInput.trim() || undefined,
      });
      if (res.status === 'setup_2fa') {
        setSetup2fa({
          setupToken: res.setupToken,
          otpauthUrl: res.otpauthUrl,
          manualSecret: res.manualSecret,
        });
        setTotpInput('');
        return;
      }
      if (res.status === 'needs_2fa') {
        setNeeds2faStep(true);
        return;
      }
      saveAdminSession(res.sessionToken, res.expiresAt, { provider: 'password_2fa' });
      const verified = await verifyProxyAdminSession(res.sessionToken);
      await enterAuthenticatedSession(res.sessionToken, 'session', verified, {
        provider: 'password_2fa',
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Accesso fallito.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSetup2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setup2fa) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await completeAdmin2FASetup({
        setupToken: setup2fa.setupToken,
        totpCode: totpInput.trim(),
      });
      saveAdminSession(res.sessionToken, res.expiresAt, { provider: 'password_2fa' });
      setAuthStatus((prev) => (prev ? { ...prev, totpEnabled: true } : prev));
      const verified = await verifyProxyAdminSession(res.sessionToken);
      await enterAuthenticatedSession(res.sessionToken, 'session', verified, {
        provider: 'password_2fa',
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Attivazione 2FA fallita.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Load auth status + resume existing 30-day session (or fallback PAT in sessionStorage)
  useEffect(() => {
    void fetchAuthStatus()
      .then((status) => setAuthStatus(status))
      .catch(() =>
        setAuthStatus({
          passwordAuthConfigured: false,
          totpEnabled: false,
          googleAuthConfigured: false,
          googleClientId: null,
        }),
      );

    const savedSession = loadSavedAdminSession();
    if (savedSession) {
      void performSessionResume(savedSession.token, {
        email: savedSession.email ?? null,
        provider: savedSession.provider ?? 'password_2fa',
      });
      return;
    }
    const savedPat = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (savedPat) {
      void performPatLogin(savedPat, false);
    }
  }, [performPatLogin, performSessionResume]);

  const handleLogout = () => {
    clearSavedAdminSession();
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setActiveToken(null);
    setSession(null);
    setSessionEmail(null);
    setSessionProvider(null);
    setTokenInput('');
    setPasswordInput('');
    setTotpInput('');
    setSetup2fa(null);
    setNeeds2faStep(false);
    setWorkingTeams([]);
    setPendingUploads({});
    setPendingDeletes([]);
    setApprovedSubmissionIds([]);
    setLastCommit(null);
    setStatusError(null);
  };

  const handleLogoutAllDevices = async () => {
    if (!activeToken || authMode !== 'session') return;
    if (
      !window.confirm(
        'Disconnettere tutti i dispositivi attualmente collegati al pannello Admin?',
      )
    ) {
      return;
    }
    try {
      await logoutAllAdminDevices(activeToken);
      handleLogout();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Errore disconnessione dispositivi.');
    }
  };

  const uploadsList = useMemo(() => Object.values(pendingUploads), [pendingUploads]);
  const manifestChanged = useMemo(
    () => workingTeams.length > 0 && JSON.stringify(workingTeams) !== baseSnapshot,
    [workingTeams, baseSnapshot],
  );
  const isDirty =
    manifestChanged || uploadsList.length > 0 || pendingDeletes.length > 0 || !manifestExists;

  const autoCommitMessage = useMemo(() => {
    const parts: string[] = [];
    if (uploadsList.length > 0) parts.push(`+${uploadsList.length} foto`);
    if (pendingDeletes.length > 0) parts.push(`-${pendingDeletes.length} file`);
    if (!manifestExists) parts.push('init manifest.json');
    else if (manifestChanged && parts.length === 0) parts.push('aggiorna squadre/giocatori');
    return `chore(teams): ${parts.join(', ') || 'aggiornamento squadre'}`;
  }, [uploadsList.length, pendingDeletes.length, manifestChanged, manifestExists]);

  const selectedTeam = useMemo(
    () => workingTeams.find((t) => t.id === selectedTeamId) ?? workingTeams[0] ?? null,
    [workingTeams, selectedTeamId],
  );

  const normalTeamCount = useMemo(
    () => workingTeams.filter((t) => !t.isMixTeam).length,
    [workingTeams],
  );

  const resolvePreviewUrl = useCallback(
    (publicPath: string): string => {
      const staged = Object.values(pendingUploads).find((u) => u.publicPath === publicPath);
      if (staged) return staged.dataUrl;
      if (publicPath.startsWith('./teams/') && branch) {
        return getRawGithubImageUrl(GITHUB_OWNER, GITHUB_REPO, branch, publicPath);
      }
      return publicPath;
    },
    [pendingUploads, branch],
  );

  const handleBranchChange = (nextBranch: string) => {
    if (!activeToken || nextBranch === branch) return;
    if (
      isDirty &&
      manifestExists &&
      !window.confirm(
        'Hai modifiche non salvate sul branch corrente. Vuoi cambiarlo e scartarle?',
      )
    ) {
      return;
    }
    setBranch(nextBranch);
    setLastCommit(null);
    void loadBranch(activeToken, nextBranch);
  };

  const handleDiscardChanges = () => {
    if (!window.confirm('Annullare tutte le modifiche locali non ancora committate?')) return;
    try {
      const parsed = JSON.parse(baseSnapshot) as TeamConfig[];
      setWorkingTeams(cloneTeams(parsed));
    } catch {
      // ignora
    }
    setPendingUploads({});
    setPendingDeletes([]);
    setApprovedSubmissionIds([]);
    setDeleteConfirmId(null);
    setCommitMessage('');
    setStatusError(null);
  };

  const handleSaveCommit = async () => {
    if (!activeToken || !isDirty) return;
    setSaving(true);
    setStatusError(null);
    setLastCommit(null);
    try {
      const result =
        authMode === 'session'
          ? await commitProxyAdminChanges({
              sessionToken: activeToken,
              branch,
              message: commitMessage.trim() || autoCommitMessage,
              teams: workingTeams,
              uploads: uploadsList.map((u) => ({ repoPath: u.repoPath, base64: u.base64 })),
              deleteRepoPaths: pendingDeletes,
            })
          : await commitAdminChanges({
              token: activeToken,
              branch,
              message: commitMessage.trim() || autoCommitMessage,
              teams: workingTeams,
              uploads: uploadsList.map((u) => ({ repoPath: u.repoPath, base64: u.base64 })),
              deleteRepoPaths: pendingDeletes,
            });
      const idsToClean = [...approvedSubmissionIds];
      setBaseSnapshot(JSON.stringify(workingTeams));
      setManifestExists(true);
      setPendingUploads({});
      setPendingDeletes([]);
      setApprovedSubmissionIds([]);
      setCommitMessage('');
      setLastCommit({ sha: result.commitSha, url: result.commitUrl, branch });
      if (branch === (session?.defaultBranch || 'main')) {
        applyImmediateTeams(workingTeams, result.commitSha, GITHUB_OWNER, GITHUB_REPO);
      }
      if (idsToClean.length > 0) {
        void deleteInboxSubmissionsBatch(activeToken, idsToClean).catch(() => {
          // Non bloccare il salvataggio GitHub se la pulizia coda R2 fallisce temporaneamente
        });
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Errore durante il commit su GitHub.');
    } finally {
      setSaving(false);
    }
  };

  const updateTeam = (teamId: string, updater: (team: TeamConfig) => TeamConfig) => {
    setWorkingTeams((prev) => prev.map((t) => (t.id === teamId ? updater(t) : t)));
  };

  const queueDeleteIfCommitted = (publicPath: string | undefined) => {
    if (!publicPath) return;
    const repoPath = publicPathToRepoPath(publicPath);
    if (!repoPath) return;
    if (pendingUploads[repoPath]) {
      setPendingUploads((prev) => {
        const next = { ...prev };
        delete next[repoPath];
        return next;
      });
      return;
    }
    setPendingDeletes((prev) => (prev.includes(repoPath) ? prev : [...prev, repoPath]));
  };

  const handleConfirmPhotoUpload = ({
    image,
    playerName,
  }: {
    image: ProcessedImage;
    playerName: string;
  }) => {
    if (!uploadTarget) return;
    const repoPath = buildCardPhotoRepoPath(
      uploadTarget.teamId,
      uploadTarget.cardId,
      playerName || undefined,
    );
    const publicPath = repoPathToPublicPath(repoPath);

    setPendingUploads((prev) => ({
      ...prev,
      [repoPath]: {
        repoPath,
        publicPath,
        base64: image.base64,
        dataUrl: image.dataUrl,
        sizeBytes: image.sizeBytes,
      },
    }));

    const newEntry: CardPhotoEntry = playerName
      ? { src: publicPath, playerName }
      : { src: publicPath };

    updateTeam(uploadTarget.teamId, (team) => {
      const existing = normalizeCardArtEntries(team.cardArt?.[uploadTarget.cardId]);
      return {
        ...team,
        cardArt: {
          ...(team.cardArt ?? {}),
          [uploadTarget.cardId]: [...existing, newEntry],
        },
      };
    });

    setUploadTarget(null);
  };

  const handleApproveInboxSubmission = (payload: ApprovedSubmissionPayload) => {
    const repoPath = buildCardPhotoRepoPath(
      payload.teamId,
      payload.cardId,
      payload.playerName || undefined,
    );
    const publicPath = repoPathToPublicPath(repoPath);

    setPendingUploads((prev) => ({
      ...prev,
      [repoPath]: {
        repoPath,
        publicPath,
        base64: payload.base64,
        dataUrl: payload.dataUrl,
        sizeBytes: payload.sizeBytes,
      },
    }));

    const newEntry: CardPhotoEntry = payload.playerName
      ? { src: publicPath, playerName: payload.playerName }
      : { src: publicPath };

    updateTeam(payload.teamId, (team) => {
      const existing = normalizeCardArtEntries(team.cardArt?.[payload.cardId]);
      return {
        ...team,
        cardArt: {
          ...(team.cardArt ?? {}),
          [payload.cardId]: [...existing, newEntry],
        },
      };
    });

    setApprovedSubmissionIds((prev) =>
      prev.includes(payload.submissionId) ? prev : [...prev, payload.submissionId],
    );
  };

  const handleUpdatePhotoPlayerName = (
    teamId: string,
    cardId: CardTypeId,
    index: number,
    playerName: string,
  ) => {
    updateTeam(teamId, (team) => {
      const list = normalizeCardArtEntries(team.cardArt?.[cardId]).map((e) => ({ ...e }));
      if (!list[index]) return team;
      const trimmed = playerName;
      if (trimmed) list[index].playerName = trimmed;
      else delete list[index].playerName;
      return {
        ...team,
        cardArt: {
          ...(team.cardArt ?? {}),
          [cardId]: list,
        },
      };
    });
  };

  const handleCartoonizeExistingPhoto = async (
    teamId: string,
    cardId: CardTypeId,
    index: number,
    entry: CardPhotoEntry,
  ) => {
    const opKey = `${teamId}:${cardId}:${index}`;
    setCartoonizingKey(opKey);
    setStatusError(null);
    try {
      const sourceUrl = resolvePreviewUrl(entry.src);
      const processed = await cartoonizeImageUrl(sourceUrl);
      queueDeleteIfCommitted(entry.src);

      const repoPath = buildCardPhotoRepoPath(teamId, cardId, entry.playerName || undefined);
      const publicPath = repoPathToPublicPath(repoPath);

      setPendingUploads((prev) => ({
        ...prev,
        [repoPath]: {
          repoPath,
          publicPath,
          base64: processed.base64,
          dataUrl: processed.dataUrl,
          sizeBytes: processed.sizeBytes,
        },
      }));

      updateTeam(teamId, (team) => {
        const list = normalizeCardArtEntries(team.cardArt?.[cardId]).map((e) => ({ ...e }));
        if (!list[index]) return team;
        list[index] = {
          ...list[index],
          src: publicPath,
        };
        return {
          ...team,
          cardArt: {
            ...(team.cardArt ?? {}),
            [cardId]: list,
          },
        };
      });
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Errore applicazione filtro cartoon alla foto.',
      );
    } finally {
      setCartoonizingKey(null);
    }
  };

  const handleRemovePhoto = (teamId: string, cardId: CardTypeId, index: number) => {
    const team = workingTeams.find((t) => t.id === teamId);
    if (!team) return;
    const list = normalizeCardArtEntries(team.cardArt?.[cardId]);
    const target = list[index];
    if (!target) return;

    queueDeleteIfCommitted(target.src);

    updateTeam(teamId, (t) => {
      const remaining = normalizeCardArtEntries(t.cardArt?.[cardId]).filter(
        (_, i) => i !== index,
      );
      const nextArt = { ...(t.cardArt ?? {}) };
      if (remaining.length > 0) nextArt[cardId] = remaining;
      else delete nextArt[cardId];
      return { ...t, cardArt: Object.keys(nextArt).length > 0 ? nextArt : undefined };
    });
  };

  const handleCreateTeam = (team: TeamConfig, logoImage?: ProcessedImage) => {
    let created = team;
    if (logoImage) {
      const repoPath = buildTeamLogoRepoPath(team.id);
      const publicPath = repoPathToPublicPath(repoPath);
      setPendingUploads((prev) => ({
        ...prev,
        [repoPath]: {
          repoPath,
          publicPath,
          base64: logoImage.base64,
          dataUrl: logoImage.dataUrl,
          sizeBytes: logoImage.sizeBytes,
        },
      }));
      created = { ...team, logo: publicPath };
    }

    setWorkingTeams((prev) => {
      const next = [...prev, created];
      return next.map((t) =>
        t.isMixTeam
          ? {
              ...t,
              mixFromTeamIds: Array.from(new Set([...(t.mixFromTeamIds ?? []), created.id])),
            }
          : t,
      );
    });
    setSelectedTeamId(created.id);
    setActiveTab('cards');
    setNewTeamOpen(false);
  };

  const handleUploadTeamLogo = async (teamId: string, file: File | undefined) => {
    if (!file) return;
    setLogoUploading(true);
    setStatusError(null);
    try {
      const processed = await processTeamLogo(file);
      const currentTeam = workingTeams.find((t) => t.id === teamId);
      if (currentTeam?.logo) {
        queueDeleteIfCommitted(currentTeam.logo);
      }
      const repoPath = buildTeamLogoRepoPath(teamId);
      const publicPath = repoPathToPublicPath(repoPath);
      setPendingUploads((prev) => ({
        ...prev,
        [repoPath]: {
          repoPath,
          publicPath,
          base64: processed.base64,
          dataUrl: processed.dataUrl,
          sizeBytes: processed.sizeBytes,
        },
      }));
      updateTeam(teamId, (t) => ({ ...t, logo: publicPath }));
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Errore caricamento logo.');
    } finally {
      setLogoUploading(false);
    }
  };

  const handleRemoveTeamLogo = (teamId: string) => {
    const currentTeam = workingTeams.find((t) => t.id === teamId);
    if (currentTeam?.logo) {
      queueDeleteIfCommitted(currentTeam.logo);
    }
    updateTeam(teamId, (t) => {
      const next = { ...t };
      delete next.logo;
      return next;
    });
  };

  const handleDeleteTeam = (teamId: string) => {
    const team = workingTeams.find((t) => t.id === teamId);
    if (!team || team.isMixTeam || normalTeamCount <= 2) return;

    if (team.logo) queueDeleteIfCommitted(team.logo);
    if (team.cardArt) {
      for (const spec of Object.values(team.cardArt)) {
        for (const entry of normalizeCardArtEntries(spec)) {
          queueDeleteIfCommitted(entry.src);
        }
      }
    }

    const next = workingTeams
      .filter((t) => t.id !== teamId)
      .map((t) =>
        t.isMixTeam
          ? {
              ...t,
              mixFromTeamIds: (t.mixFromTeamIds ?? []).filter((id) => id !== teamId),
            }
          : t,
      );
    setWorkingTeams(next);
    setDeleteConfirmId(null);
    setSelectedTeamId(next[0]?.id ?? '');
    setActiveTab('cards');
  };

  const handleToggleTeamDivision = (teamId: string, div: TeamDivision) => {
    updateTeam(teamId, (team) => {
      const exists = team.divisions.includes(div);
      if (exists && team.divisions.length === 1) return team;
      return {
        ...team,
        divisions: exists
          ? team.divisions.filter((d) => d !== div)
          : [...team.divisions, div],
      };
    });
  };

  const handleToggleMixSource = (mixTeamId: string, sourceTeamId: string) => {
    updateTeam(mixTeamId, (team) => {
      const current = team.mixFromTeamIds ?? [];
      const exists = current.includes(sourceTeamId);
      return {
        ...team,
        mixFromTeamIds: exists
          ? current.filter((id) => id !== sourceTeamId)
          : [...current, sourceTeamId],
      };
    });
  };

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_CARDS.filter((card) => {
      if (deckFilter !== 'all' && card.deck !== deckFilter) return false;
      const entries = selectedTeam
        ? normalizeCardArtEntries(selectedTeam.cardArt?.[card.id])
        : [];
      if (photoFilter === 'with' && entries.length === 0) return false;
      if (photoFilter === 'without' && entries.length > 0) return false;
      if (q) {
        const matchesCard =
          card.name.toLowerCase().includes(q) ||
          card.nameIt.toLowerCase().includes(q) ||
          card.id.toLowerCase().includes(q);
        const matchesPlayer = entries.some((e) =>
          (e.playerName ?? '').toLowerCase().includes(q),
        );
        if (!matchesCard && !matchesPlayer) return false;
      }
      return true;
    });
  }, [deckFilter, photoFilter, searchQuery, selectedTeam]);

  // ── Login View ─────────────────────────────────────────────────────────────
  if (!session || !activeToken) {
    const passwordReady = authStatus?.passwordAuthConfigured === true;
    const totpAlreadyEnabled = authStatus?.totpEnabled === true;
    const googleReady =
      authStatus?.googleAuthConfigured === true && Boolean(authStatus.googleClientId);

    const copyManualSecret = async () => {
      if (!setup2fa?.manualSecret) return;
      try {
        await navigator.clipboard.writeText(setup2fa.manualSecret);
        setSecretCopied(true);
        window.setTimeout(() => setSecretCopied(false), 1800);
      } catch {
        // ignore
      }
    };

    return (
      <div className="mx-auto flex w-full max-w-xl flex-col justify-center px-4 py-10 sm:py-16">
        <div className="rounded-3xl border border-amber-400/30 bg-slate-900/95 p-6 shadow-2xl sm:p-8">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                {passwordReady ? (
                  <Lock className="h-6 w-6" />
                ) : (
                  <KeyRound className="h-6 w-6" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-black text-white">Admin Squadre & Foto</h1>
                <p className="text-xs text-slate-400">
                  {googleReady && passwordReady
                    ? 'Accesso rapido con Google o Password + 2FA Authenticator'
                    : googleReady
                      ? 'Accesso rapido con Google per gli admin autorizzati'
                      : passwordReady
                        ? 'Accesso protetto con Password + 2FA Authenticator'
                        : `${GITHUB_OWNER}/${GITHUB_REPO} · GitHub API (+ 2FA account)`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Gioco
            </button>
          </div>

          {/* Prima configurazione 2FA (QR Code) */}
          {!setup2fa && googleReady && authStatus?.googleClientId && (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-slate-700/80 bg-slate-950/70 p-4 text-center">
                <p className="text-xs font-extrabold text-slate-200">
                  Accesso rapido con Google
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Per tutti i referenti LSDF con email autorizzata — nessuna password né app 2FA.
                </p>
                <div className="mt-3">
                  <GoogleSignInButton
                    clientId={authStatus.googleClientId}
                    disabled={authLoading}
                    onCredential={(cred) => void handleGoogleCredential(cred)}
                    onError={(msg) => setAuthError(msg)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                <div className="h-px flex-1 bg-slate-800" />
                <span>oppure</span>
                <div className="h-px flex-1 bg-slate-800" />
              </div>
            </div>
          )}

          {setup2fa ? (
            <form className="mt-5 space-y-4" onSubmit={(e) => void handleSetup2faSubmit(e)}>
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Configura l’app Authenticator (una sola volta)
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Inquadra il QR code con <strong>Google Authenticator</strong>,{' '}
                  <strong>Microsoft Authenticator</strong> o <strong>Apple Password</strong>.
                </p>

                {qrDataUrl && (
                  <div className="mx-auto mt-3 inline-block rounded-2xl bg-white p-2.5 shadow-lg">
                    <img
                      src={qrDataUrl}
                      alt="QR Code 2FA Pocket Ultimate"
                      className="h-48 w-48"
                    />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <code className="rounded-lg bg-slate-950 px-2.5 py-1 text-[11px] font-bold tracking-wider text-amber-300">
                    {setup2fa.manualSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyManualSecret()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                  >
                    {secretCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copiato
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copia chiave
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Codice a 6 cifre dall’app
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpInput}
                  onChange={(e) => setTotpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-center text-2xl font-black tracking-[0.4em] text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {authError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading || totpInput.length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
              >
                {authLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Attivazione 2FA...
                  </>
                ) : (
                  'Attiva 2FA e accedi'
                )}
              </button>
            </form>
          ) : passwordReady ? (
            <>
              {/* Login principale Password + 2FA */}
              <form className="mt-5 space-y-4" onSubmit={(e) => void handlePasswordSubmit(e)}>
                <div>
                  <label className="mb-1.5 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                    Password Admin
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Inserisci la password"
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-3.5 pr-11 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white"
                      aria-label="Mostra o nascondi password"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {(totpAlreadyEnabled || needs2faStep) && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                      Codice 2FA (6 cifre dall’app Authenticator)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={totpInput}
                      onChange={(e) =>
                        setTotpInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="123456"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-center text-2xl font-black tracking-[0.4em] text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                )}

                {authError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    authLoading ||
                    !passwordInput ||
                    ((totpAlreadyEnabled || needs2faStep) && totpInput.length !== 6)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:opacity-40"
                >
                  {authLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifica in corso...
                    </>
                  ) : (
                    'Accedi'
                  )}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  Resti collegato per <strong>30 giorni</strong> su questo dispositivo (revocabile in qualsiasi momento).
                </p>
              </form>

              {/* Fallback discreto con token GitHub */}
              <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/60">
                <button
                  type="button"
                  onClick={() => setShowPatFallback((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-400 hover:text-slate-200"
                >
                  <span>Accesso alternativo con token GitHub</span>
                  {showPatFallback ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showPatFallback && (
                  <form
                    className="space-y-3 border-t border-slate-800 p-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void performPatLogin(tokenInput, true);
                    }}
                  >
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="github_pat_..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={authLoading || !tokenInput.trim()}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                    >
                      Accedi con Token GitHub
                    </button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <>
              {authStatus !== null && (
                <div className="mt-4 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100">
                  <strong>Password + 2FA pronto da attivare:</strong> imposta i segreti{' '}
                  <code>GITHUB_TOKEN</code> e <code>ADMIN_PASSWORD</code> sul Worker e rifai il deploy. Nel frattempo puoi accedere normalmente con il token GitHub qui sotto.
                </div>
              )}

              <form
                className="mt-5 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void performPatLogin(tokenInput, true);
                }}
              >
                <div>
                  <label className="mb-1.5 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                    GitHub Fine-Grained Personal Access Token
                  </label>
                  <div className="relative">
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="github_pat_..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-3.5 pr-11 text-sm font-mono text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white"
                      aria-label="Mostra o nascondi token"
                    >
                      {showToken ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Il token resta solo in memoria temporanea di questa scheda (<code>sessionStorage</code>) e viene eliminato quando chiudi la scheda o premi &ldquo;Esci&rdquo;.
                  </p>
                </div>

                {authError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || !tokenInput.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:opacity-40"
                >
                  {authLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifica permessi su GitHub...
                    </>
                  ) : (
                    'Accedi con GitHub'
                  )}
                </button>
              </form>

              {/* Guide */}
              <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/60">
                <button
                  type="button"
                  onClick={() => setGuideOpen((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-extrabold text-slate-200"
                >
                  <span>Come creare un token sicuro (solo questa repo)?</span>
                  {guideOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                {guideOpen && (
                  <ol className="list-decimal space-y-2 border-t border-slate-800 px-8 py-3.5 text-xs leading-relaxed text-slate-300">
                    <li>
                      Assicurati di avere la <strong>2FA attiva</strong> sul tuo account GitHub.
                    </li>
                    <li>
                      Apri{' '}
                      <a
                        href="https://github.com/settings/personal-access-tokens/new"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-amber-300 underline"
                      >
                        GitHub Fine-Grained Tokens
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      .
                    </li>
                    <li>
                      Dai un nome (es. <code>Pocket Ultimate Admin</code>) e scegli una scadenza (es. 90 giorni).
                    </li>
                    <li>
                      In <strong>Repository access</strong> seleziona <strong>Only select repositories</strong> → <code>{GITHUB_OWNER}/{GITHUB_REPO}</code>.
                    </li>
                    <li>
                      In <strong>Repository permissions → Contents</strong> imposta <strong>Read and write</strong> (non servono altri permessi).
                    </li>
                    <li>Genera il token e incollalo qui sopra.</li>
                  </ol>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ── Authenticated Admin Dashboard ──────────────────────────────────────────
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-3 py-4 sm:px-5 sm:py-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 shadow-xl">
        <div className="flex items-center gap-3">
          <img
            src={session.avatarUrl}
            alt={session.login}
            className="h-10 w-10 rounded-full border border-amber-400/50"
          />
          <div>
            <h1 className="text-base font-black text-white sm:text-lg">
              Pannello Admin · Squadre & Foto
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>@{session.login}</span>
              <span>·</span>
              <span>
                {GITHUB_OWNER}/{GITHUB_REPO}
              </span>
              {authMode === 'session' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {sessionProvider === 'google' && sessionEmail
                    ? `Google · ${sessionEmail}`
                    : '2FA · 30g'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Section switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setAdminSection('teams')}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                adminSection === 'teams'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Squadre & Foto
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('inbox')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                adminSection === 'inbox'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              Foto inviate
              {inboxPendingCount > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] leading-none font-black text-white">
                  {inboxPendingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('admins')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                adminSection === 'admins'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Admin
            </button>
          </div>

          {/* Branch Selector */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5">
            <GitBranch className="h-3.5 w-3.5 text-amber-300" />
            <select
              value={branch}
              onChange={(e) => handleBranchChange(e.target.value)}
              className="bg-transparent text-xs font-extrabold text-white focus:outline-none"
            >
              {session.branches.map((b) => (
                <option key={b} value={b} className="bg-slate-900 text-white">
                  {b}
                </option>
              ))}
            </select>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                branch === 'main'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-cyan-500/20 text-cyan-200'
              }`}
            >
              {branch === 'main' ? 'Live' : 'Dev'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => activeToken && void loadBranch(activeToken, branch)}
            disabled={loadingManifest || saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            title="Ricarica manifest dal branch"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingManifest ? 'animate-spin' : ''}`} />
            Ricarica
          </button>

          {authMode === 'session' && (
            <button
              type="button"
              onClick={() => void handleLogoutAllDevices()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700"
              title="Revoca la sessione su tutti i dispositivi"
            >
              Disconnetti tutti
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
          >
            <LogOut className="h-3.5 w-3.5" />
            Esci
          </button>

          <button
            type="button"
            onClick={() => {
              if (
                isDirty &&
                manifestExists &&
                !window.confirm('Ci sono modifiche non salvate. Vuoi tornare al gioco?')
              ) {
                return;
              }
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-950 hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Torna al gioco
          </button>
        </div>
      </header>

      {/* Alerts */}
      {!manifestExists && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200">
          Sul branch <code>{branch}</code> non esiste ancora <code>public/teams/manifest.json</code>: al primo salvataggio verrà creato automaticamente con le squadre attuali.
        </div>
      )}

      {statusError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {statusError}
        </div>
      )}

      {lastCommit && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>
              Commit pubblicato su <code>{lastCommit.branch}</code> ({lastCommit.sha.slice(0, 7)})!
              {lastCommit.branch === (session?.defaultBranch || 'main')
                ? ' Le modifiche sono già visibili subito in questa sessione di gioco (e GitHub Pages si aggiornerà in ~40 secondi).'
                : ` Salvato sul branch di sviluppo ${lastCommit.branch}: per pubblicare sul sito live seleziona "${session?.defaultBranch || 'main'}".`}
            </span>
          </div>
          <a
            href={lastCommit.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-400/20 px-2.5 py-1 font-extrabold text-emerald-200 hover:bg-emerald-400/30"
          >
            Vedi commit
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Sticky Save Bar */}
      {isDirty && (
        <div className="sticky bottom-3 z-40 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-slate-900/95 px-4 py-3 shadow-2xl shadow-amber-500/20 backdrop-blur">
          <div className="space-y-0.5 text-xs">
            <div className="font-black text-amber-300">
              Modifiche non ancora salvate! Premi &ldquo;Salva su GitHub&rdquo; per renderle visibili nel gioco
            </div>
            <div className="font-semibold text-slate-300">
              {uploadsList.length} foto/loghi nuovi · {pendingDeletes.length} eliminazioni
              {manifestChanged || !manifestExists ? ' · manifest.json aggiornato' : ''}
            </div>
            {branch !== (session?.defaultBranch || 'main') && (
              <div className="font-bold text-amber-200">
                Attenzione: stai salvando sul branch <code>{branch}</code> (non aggiorna il sito live: seleziona <code>{session?.defaultBranch || 'main'}</code> per pubblicare).
              </div>
            )}
          </div>
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none">
            <input
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder={autoCommitMessage}
              className="w-full min-w-[200px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none sm:w-64"
            />
            <button
              type="button"
              onClick={handleDiscardChanges}
              disabled={saving}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 disabled:opacity-40"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => void handleSaveCommit()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow hover:bg-amber-300 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Commit in corso...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Salva su GitHub (1 commit)
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Main Layout */}
      {adminSection === 'admins' ? (
        <AllowedAdminsPanel token={activeToken} currentEmail={sessionEmail} />
      ) : adminSection === 'inbox' ? (
        <InboxPanel
          githubToken={activeToken}
          teams={workingTeams}
          approvedIds={approvedSubmissionIds}
          onApprove={handleApproveInboxSubmission}
          onCreateTeamFromName={(name) => {
            setNewTeamInitialName(name);
            setNewTeamOpen(true);
          }}
          onZoom={(payload) => setLightbox(payload)}
          onCountChange={setInboxPendingCount}
        />
      ) : loadingManifest ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/80 py-16 text-sm text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          Caricamento squadre da <code>{branch}</code>...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr]">
          {/* Sidebar Squadre */}
          <aside className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-black tracking-wider text-slate-400 uppercase">
                Squadre ({workingTeams.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setNewTeamInitialName('');
                  setNewTeamOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuova
              </button>
            </div>

            <div className="space-y-1.5">
              {workingTeams.map((team) => {
                const active = selectedTeam?.id === team.id;
                const count = countTeamCustomCards(team, workingTeams);
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      setSelectedTeamId(team.id);
                      setDeleteConfirmId(null);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-amber-400 bg-slate-800 ring-1 ring-amber-400/40'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {team.logo ? (
                        <img
                          src={resolvePreviewUrl(team.logo)}
                          alt={team.name}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="h-9 w-9 shrink-0 rounded-lg bg-white/95 object-contain p-0.5 shadow"
                        />
                      ) : (
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-black text-white"
                          style={{
                            background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
                          }}
                        >
                          {team.shortName}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-extrabold text-white">
                            {team.name}
                          </span>
                          {team.isMixTeam && (
                            <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {team.isMixTeam ? 'MIX' : team.divisions.join(' · ')}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                      <Camera className="h-2.5 w-2.5 text-amber-300" />
                      {count}/23
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Area */}
          {selectedTeam && (
            <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              {/* Team Header & Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-3">
                  {selectedTeam.logo ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          src: resolvePreviewUrl(selectedTeam.logo!),
                          fallbackSrc: selectedTeam.logo,
                          title: `Logo ${selectedTeam.name}`,
                          subtitle: selectedTeam.association,
                          isLogo: true,
                        })
                      }
                      title="Clicca per ingrandire il logo"
                      className="group relative h-11 w-11 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-white/95 p-1 shadow ring-1 ring-white/20 transition hover:ring-amber-400"
                    >
                      <img
                        src={resolvePreviewUrl(selectedTeam.logo)}
                        alt={selectedTeam.name}
                        className="h-full w-full object-contain"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-slate-950/50 opacity-0 transition group-hover:opacity-100">
                        <ZoomIn className="h-4 w-4 text-white" />
                      </span>
                    </button>
                  ) : (
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-xs font-black text-white shadow"
                      style={{
                        background: `linear-gradient(135deg, ${selectedTeam.colors.primary}, ${selectedTeam.colors.secondary})`,
                      }}
                    >
                      {selectedTeam.shortName}
                    </div>
                  )}
                  <div>
                    <h2 className="text-lg font-black text-white">{selectedTeam.name}</h2>
                    <p className="text-xs text-slate-400">
                      {selectedTeam.association} · {selectedTeam.city} ·{' '}
                      <strong>{countTeamCustomCards(selectedTeam, workingTeams)}/23</strong> carte personalizzate
                    </p>
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('cards')}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                      activeTab === 'cards'
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Foto Carte (23)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                      activeTab === 'details'
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Dettagli & Logo
                  </button>
                </div>
              </div>

              {/* Tab 1: Cards */}
              {activeTab === 'cards' && (
                <>
                  {selectedTeam.isMixTeam ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/25 p-4">
                        <div className="flex items-center gap-2 text-sm font-extrabold text-cyan-200">
                          <Sparkles className="h-4 w-4 text-amber-300" />
                          Squadra Mix automatica
                        </div>
                        <p className="mt-1 text-xs text-slate-300">
                          <strong>{selectedTeam.name}</strong> non ha foto proprie: pesca automaticamente dalle squadre spuntate qui sotto mantenendo badge e nome giocatore originali.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {workingTeams
                            .filter((t) => !t.isMixTeam)
                            .map((src) => {
                              const checked = (selectedTeam.mixFromTeamIds ?? []).includes(
                                src.id,
                              );
                              return (
                                <label
                                  key={src.id}
                                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                    checked
                                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                                      : 'border-slate-700 bg-slate-950 text-slate-400'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      handleToggleMixSource(selectedTeam.id, src.id)
                                    }
                                    className="accent-cyan-400"
                                  />
                                  {src.name}
                                  <span className="text-[10px] text-slate-300">
                                    ({countTeamCustomCards(src, workingTeams)})
                                  </span>
                                </label>
                              );
                            })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {ALL_CARDS.map((card) => {
                          const resolved = resolveCardArt(
                            selectedTeam,
                            card.id,
                            card.id,
                            workingTeams,
                          );
                          return (
                            <div
                              key={card.id}
                              className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    src: resolved.isCustom
                                      ? resolvePreviewUrl(resolved.src)
                                      : getDrawingUrl(card.id, selectedTeam),
                                    fallbackSrc: resolved.defaultSrc,
                                    title: getCardName(card.id),
                                    subtitle: resolved.isCustom
                                      ? `Origine: ${resolved.badgeLabel}`
                                      : 'Disegno del gioco',
                                    playerName: resolved.playerName,
                                  })
                                }
                                title="Clicca per ingrandire"
                                className="group relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden bg-slate-900"
                              >
                                {resolved.isCustom ? (
                                  <img
                                    src={resolvePreviewUrl(resolved.src)}
                                    alt={getCardName(card.id)}
                                    onError={(e) => {
                                      e.currentTarget.src = resolved.defaultSrc;
                                    }}
                                    className="h-full w-full object-cover object-[50%_20%] transition group-hover:scale-105"
                                  />
                                ) : (
                                  <PaintedCard cardId={card.id} team={selectedTeam} />
                                )}
                                <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white opacity-0 transition group-hover:opacity-100">
                                  <ZoomIn className="h-3.5 w-3.5" />
                                </span>
                                <span
                                  className="absolute bottom-1.5 right-1.5 rounded px-1.5 py-0.5 text-[9px] font-black text-white"
                                  style={{ backgroundColor: resolved.badgeColor }}
                                >
                                  {resolved.isCustom ? resolved.badgeLabel : 'DISEGNO'}
                                </span>
                                {resolved.playerName && (
                                  <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-black text-white">
                                    {resolved.playerName}
                                  </span>
                                )}
                              </button>
                              <div className="px-2.5 py-2 text-xs font-bold text-white">
                                {getCardName(card.id)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Filter bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              ['all', 'Tutte (23)'],
                              ['offense', 'Attacco (9)'],
                              ['defense', 'Difesa (14)'],
                            ] as const
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setDeckFilter(id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                                deckFilter === id
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                          <select
                            value={photoFilter}
                            onChange={(e) =>
                              setPhotoFilter(e.target.value as 'all' | 'with' | 'without')
                            }
                            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-200 focus:outline-none"
                          >
                            <option value="all">Stato: tutte</option>
                            <option value="with">Con foto custom</option>
                            <option value="without">Senza foto custom</option>
                          </select>
                        </div>

                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cerca carta o giocatore..."
                            className="w-52 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Cards grid */}
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {filteredCards.map((card) => {
                          const entries = normalizeCardArtEntries(
                            selectedTeam.cardArt?.[card.id],
                          );
                          const isOffense = card.deck === 'offense';
                          return (
                            <div
                              key={card.id}
                              className={`flex flex-col gap-3 rounded-2xl border p-3.5 ${
                                isOffense
                                  ? 'border-rose-500/25 bg-slate-950/70'
                                  : 'border-sky-500/25 bg-slate-950/70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    {isOffense ? (
                                      <Swords className="h-3.5 w-3.5 text-rose-400" />
                                    ) : (
                                      <Shield className="h-3.5 w-3.5 text-sky-400" />
                                    )}
                                    <span className="text-sm font-black text-white">
                                      {getCardName(card.id)}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[10px] text-slate-400">
                                    {isOffense ? 'Attacco' : 'Difesa'} · ×{card.quantity} nel mazzo ·{' '}
                                    {'sc' in card
                                      ? card.scByRelZone
                                        ? `al dado serve ${card.scByRelZone[0]}, ${card.scByRelZone[1]} o ${card.scByRelZone[2]} secondo la zona`
                                        : card.sc === 0
                                          ? 'lancio sicuro'
                                          : `al dado serve ${card.sc} o più`
                                      : card.dc !== null
                                        ? `difesa +${card.dc}`
                                        : 'effetto speciale'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUploadTarget({
                                      teamId: selectedTeam.id,
                                      teamName: selectedTeam.name,
                                      cardId: card.id,
                                      cardName: getCardName(card.id),
                                      deck: card.deck,
                                    })
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-300"
                                >
                                  <ImagePlus className="h-3.5 w-3.5" />
                                  Aggiungi foto
                                </button>
                              </div>

                              {entries.length === 0 ? (
                                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-800 bg-slate-900/60 p-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightbox({
                                        src: getDrawingUrl(card.id, selectedTeam),
                                        title: getCardName(card.id),
                                        subtitle: 'Disegno del gioco',
                                      })
                                    }
                                    title="Clicca per ingrandire"
                                    className="group relative h-16 w-[86px] shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-slate-950"
                                  >
                                    <PaintedCard cardId={card.id} team={selectedTeam} />
                                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 opacity-0 transition group-hover:opacity-100">
                                      <ZoomIn className="h-4 w-4 text-white" />
                                    </span>
                                  </button>
                                  <div className="text-[11px] text-slate-400">
                                    <div className="font-bold text-slate-300">
                                      Disegno del gioco
                                    </div>
                                    <div>Nessuna foto {selectedTeam.shortName} caricata.</div>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {entries.map((entry, idx) => {
                                    const staged = Object.values(pendingUploads).find(
                                      (u) => u.publicPath === entry.src,
                                    );
                                    const previewSrc = resolvePreviewUrl(entry.src);
                                    return (
                                      <div
                                        key={`${entry.src}-${idx}`}
                                        className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-2"
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setLightbox({
                                              src: previewSrc,
                                              fallbackSrc: staged ? undefined : entry.src,
                                              title: getCardName(card.id),
                                              subtitle: `${selectedTeam.name}${staged ? ' · Da salvare su GitHub' : ''}`,
                                              playerName: entry.playerName,
                                            })
                                          }
                                          title="Clicca per ingrandire"
                                          className="group relative h-20 w-[106px] shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-slate-950 ring-1 ring-slate-700 transition hover:ring-amber-400"
                                        >
                                          <img
                                            src={previewSrc}
                                            alt={entry.playerName ?? getCardName(card.id)}
                                            onError={(e) => {
                                              if (!staged && e.currentTarget.src !== entry.src) {
                                                e.currentTarget.src = entry.src;
                                              }
                                            }}
                                            className="h-full w-full object-cover object-[50%_20%] transition group-hover:scale-105"
                                          />
                                          <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 opacity-0 transition group-hover:opacity-100">
                                            <ZoomIn className="h-5 w-5 text-white drop-shadow" />
                                          </span>
                                          {staged && (
                                            <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1 py-0.5 text-[8px] font-black text-slate-950 uppercase">
                                              Nuova
                                            </span>
                                          )}
                                        </button>

                                        <div className="min-w-0 flex-1 space-y-1">
                                          <input
                                            type="text"
                                            value={entry.playerName ?? ''}
                                            onChange={(e) =>
                                              handleUpdatePhotoPlayerName(
                                                selectedTeam.id,
                                                card.id,
                                                idx,
                                                e.target.value,
                                              )
                                            }
                                            placeholder='Nome giocatore (es. "Fanto")'
                                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-bold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                                          />
                                          <div className="truncate text-[10px] text-slate-500">
                                            {staged
                                              ? `Staged · ${formatBytes(staged.sizeBytes)}`
                                              : entry.src.split('/').pop()}
                                          </div>
                                        </div>

                                        <div className="flex shrink-0 flex-col gap-1.5">
                                          <button
                                            type="button"
                                            disabled={cartoonizingKey === `${selectedTeam.id}:${card.id}:${idx}`}
                                            onClick={() =>
                                              void handleCartoonizeExistingPhoto(
                                                selectedTeam.id,
                                                card.id,
                                                idx,
                                                entry,
                                              )
                                            }
                                            className="rounded-lg border border-amber-400/40 bg-amber-400/15 p-2 text-amber-200 hover:bg-amber-400/25 disabled:opacity-40"
                                            title="Applica stile Cartoon (come Giorgio)"
                                            aria-label="Applica stile Cartoon"
                                          >
                                            {cartoonizingKey === `${selectedTeam.id}:${card.id}:${idx}` ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <Sparkles className="h-3.5 w-3.5" />
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRemovePhoto(selectedTeam.id, card.id, idx)
                                            }
                                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                                            title="Rimuovi foto"
                                            aria-label="Rimuovi foto"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Tab 2: Details & Logo */}
              {activeTab === 'details' && (
                <div className="space-y-5">
                  {/* Logo editor */}
                  {(() => {
                    const stagedLogo = selectedTeam.logo
                      ? Object.values(pendingUploads).find(
                          (u) => u.publicPath === selectedTeam.logo,
                        )
                      : undefined;
                    return (
                  <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    {selectedTeam.logo ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: resolvePreviewUrl(selectedTeam.logo!),
                            fallbackSrc: stagedLogo ? undefined : selectedTeam.logo,
                            title: `Logo ${selectedTeam.name}`,
                            subtitle: stagedLogo
                              ? 'Nuovo logo · Da salvare su GitHub'
                              : selectedTeam.association,
                            isLogo: true,
                          })
                        }
                        title="Clicca per ingrandire il logo"
                        className="group relative h-24 w-24 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-white/95 p-1.5 shadow ring-1 ring-white/20 transition hover:ring-amber-400"
                      >
                        <img
                          src={resolvePreviewUrl(selectedTeam.logo)}
                          alt={selectedTeam.name}
                          className="h-full w-full object-contain"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/50 opacity-0 transition group-hover:opacity-100">
                          <ZoomIn className="h-5 w-5 text-white" />
                        </span>
                        {stagedLogo && (
                          <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1 py-0.5 text-[8px] font-black text-slate-950 uppercase">
                            Da salvare
                          </span>
                        )}
                      </button>
                    ) : (
                      <div
                        className="flex h-24 w-24 items-center justify-center rounded-2xl text-sm font-black text-white shadow"
                        style={{
                          background: `linear-gradient(135deg, ${selectedTeam.colors.primary}, ${selectedTeam.colors.secondary})`,
                        }}
                      >
                        {selectedTeam.shortName}
                      </div>
                    )}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-white">Logo Squadra</span>
                        {stagedLogo && (
                          <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300 ring-1 ring-amber-400/40">
                            Da salvare su GitHub
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        Ridimensionato automaticamente dentro 256×256 PNG con trasparenza.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          disabled={logoUploading}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                        >
                          {logoUploading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {selectedTeam.logo ? 'Sostituisci logo' : 'Carica logo'}
                        </button>
                        {selectedTeam.logo && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamLogo(selectedTeam.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Rimuovi logo
                          </button>
                        )}
                      </div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadTeamLogo(selectedTeam.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </div>
                    );
                  })()}

                  {/* Fields */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        Nome Squadra
                      </label>
                      <input
                        type="text"
                        value={selectedTeam.name}
                        onChange={(e) =>
                          updateTeam(selectedTeam.id, (t) => ({ ...t, name: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        Sigla (max 6)
                      </label>
                      <input
                        type="text"
                        value={selectedTeam.shortName}
                        onChange={(e) =>
                          updateTeam(selectedTeam.id, (t) => ({
                            ...t,
                            shortName: e.target.value.toUpperCase().slice(0, 6),
                          }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white uppercase focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        Città
                      </label>
                      <input
                        type="text"
                        value={selectedTeam.city}
                        onChange={(e) =>
                          updateTeam(selectedTeam.id, (t) => ({ ...t, city: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        Associazione
                      </label>
                      <input
                        type="text"
                        value={selectedTeam.association}
                        onChange={(e) =>
                          updateTeam(selectedTeam.id, (t) => ({
                            ...t,
                            association: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Tagline
                    </label>
                    <input
                      type="text"
                      value={selectedTeam.tagline}
                      onChange={(e) =>
                        updateTeam(selectedTeam.id, (t) => ({ ...t, tagline: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Divisioni
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {ALL_DIVISIONS.map((div) => {
                        const active = selectedTeam.divisions.includes(div);
                        return (
                          <button
                            key={div}
                            type="button"
                            onClick={() => handleToggleTeamDivision(selectedTeam.id, div)}
                            className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition ${
                              active
                                ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {div}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-300">
                      Colori Squadra
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {(
                        [
                          ['primary', 'Primario'],
                          ['secondary', 'Secondario'],
                          ['accent', 'Accento'],
                          ['discBg', 'Disco sf.'],
                          ['discText', 'Disco testo'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-[10px] font-bold text-slate-400"
                        >
                          <span>{label}</span>
                          <input
                            type="color"
                            value={selectedTeam.colors[key]}
                            onChange={(e) =>
                              updateTeam(selectedTeam.id, (t) => ({
                                ...t,
                                colors: { ...t.colors, [key]: e.target.value },
                              }))
                            }
                            className="h-8 w-full cursor-pointer rounded bg-transparent"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Danger zone */}
                  {!selectedTeam.isMixTeam && (
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4">
                      <h3 className="text-xs font-black tracking-wider text-rose-300 uppercase">
                        Zona pericolosa
                      </h3>
                      <p className="mt-1 text-xs text-slate-300">
                        {normalTeamCount <= 2
                          ? 'Non è possibile eliminare questa squadra: devono restare almeno 2 squadre normali nel gioco.'
                          : 'Elimina la squadra dal manifest e rimuove tutte le foto/logo committati nel prossimo salvataggio.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {deleteConfirmId === selectedTeam.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteTeam(selectedTeam.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-black text-white hover:bg-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Conferma eliminazione &ldquo;{selectedTeam.name}&rdquo;
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                            >
                              Annulla
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={normalTeamCount <= 2}
                            onClick={() => setDeleteConfirmId(selectedTeam.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Elimina squadra
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {uploadTarget && (
        <PhotoUploadModal
          teamName={uploadTarget.teamName}
          cardId={uploadTarget.cardId}
          cardName={uploadTarget.cardName}
          deck={uploadTarget.deck}
          onConfirm={handleConfirmPhotoUpload}
          onClose={() => setUploadTarget(null)}
        />
      )}

      {newTeamOpen && (
        <NewTeamModal
          existingIds={workingTeams.map((t) => t.id)}
          initialName={newTeamInitialName}
          onCreate={handleCreateTeam}
          onClose={() => {
            setNewTeamOpen(false);
            setNewTeamInitialName('');
          }}
        />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className={`relative w-full overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl ${
              lightbox.isLogo ? 'max-w-md' : 'max-w-2xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Chiudi anteprima"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/80 text-white shadow ring-1 ring-white/20 hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>

            {lightbox.isLogo ? (
              <div className="flex items-center justify-center bg-white p-8">
                <img
                  src={lightbox.src}
                  alt={lightbox.title}
                  onError={(e) => {
                    if (lightbox.fallbackSrc && e.currentTarget.src !== lightbox.fallbackSrc) {
                      e.currentTarget.src = lightbox.fallbackSrc;
                    }
                  }}
                  className="h-64 w-64 object-contain"
                />
              </div>
            ) : (
              <div className="relative aspect-[4/3] w-full bg-slate-950">
                <img
                  src={lightbox.src}
                  alt={lightbox.title}
                  onError={(e) => {
                    if (lightbox.fallbackSrc && e.currentTarget.src !== lightbox.fallbackSrc) {
                      e.currentTarget.src = lightbox.fallbackSrc;
                    }
                  }}
                  className="h-full w-full object-cover object-[50%_20%]"
                />
                {lightbox.playerName && (
                  <span className="absolute bottom-3 left-3 rounded-lg bg-slate-950/85 px-3 py-1 text-sm font-black tracking-wide text-white uppercase shadow-lg ring-1 ring-white/25">
                    {lightbox.playerName}
                  </span>
                )}
              </div>
            )}

            <div className="border-t border-slate-800 px-5 py-3.5 text-center">
              <div className="text-base font-black text-white">{lightbox.title}</div>
              {lightbox.subtitle && (
                <div className="mt-0.5 text-xs text-slate-400">{lightbox.subtitle}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
