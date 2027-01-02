import React, { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  ChevronRight,
  Gamepad2,
  GraduationCap,
  Globe,
  Settings,
  Users,
} from 'lucide-react';
import type { GameMode } from '../network/types';
import { clearHostedRoom, getUnfinishedMatch, saveSeat } from '../network/hostedRoom';
import { SCORE_LIMIT, type BestOf } from '../network/series';
import { LegalCard } from './Footer';
import { LanguageSwitch } from './LanguageSwitch';
import { TeamSelect } from './TeamSelect';
import { TutorialInvite } from '../tutorial/TutorialInvite';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, useTeams } from '../teams';

interface LobbyProps {
  connError: string | null;
  onStartCpu: (scoreLimit: number, teamIds: [string, string], bestOf: BestOf) => void;
  onStartLocal: (scoreLimit: number, teamIds: [string, string], bestOf: BestOf) => void;
  onCreateOnline: (scoreLimit: number, hostTeamId: string, bestOf: BestOf) => void;
  onJoinOnline: (roomCode: string) => void;
  onOpenRules: () => void;
  tutorialSeen: boolean;
  onOpenTutorial: () => void;
  onResumeOnline: (roomCode: string) => void;
}

type Tab = 'play' | 'learn' | 'more';

const MODES: { id: GameMode; Icon: typeof Bot }[] = [
  { id: 'cpu', Icon: Bot },
  { id: 'online', Icon: Globe },
  { id: 'local', Icon: Users },
];

const modeText = (id: GameMode) =>
  id === 'cpu'
    ? { label: tr('Da solo', 'Solo'), hint: tr('Contro il computer', 'Against the computer') }
    : id === 'online'
      ? { label: 'Online', hint: tr('Ognuno dal suo telefono', 'Each on their own phone') }
      : { label: tr('In due', 'Two players'), hint: tr('Stesso telefono, a turno', 'Same phone, taking turns') };

const TopBar: React.FC<{ title: string; onBack?: () => void; backRef?: React.Ref<HTMLButtonElement> }> = ({
  title,
  onBack,
  backRef,
}) => (
  <div className="mb-2 flex min-h-[3.25rem] items-center gap-2.5">
    {onBack && (
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        aria-label={tr('Indietro', 'Back')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-pu-ink shadow-pu transition active:scale-95"
      >
        <ArrowLeft className="h-[22px] w-[22px]" strokeWidth={2.6} />
      </button>
    )}
    <h1 className="text-2xl leading-tight font-black tracking-tight">{title}</h1>
  </div>
);

/** Partita singola o al meglio delle 3, entrambe da 3 punti. */
const FormatPick: React.FC<{ value: BestOf; onChange: (v: BestOf) => void }> = ({ value, onChange }) => {
  const options: { id: BestOf; label: string; hint: string; dots: number }[] = [
    { id: 1, label: tr('Partita singola', 'Single match'), hint: tr(`Si vince a ${SCORE_LIMIT} punti`, `First to ${SCORE_LIMIT} points`), dots: 1 },
    { id: 3, label: tr('Al meglio delle 3', 'Best of 3'), hint: tr(`3 partite da ${SCORE_LIMIT} punti`, `3 matches of ${SCORE_LIMIT} points`), dots: 3 },
  ];
  return (
    <div role="group" aria-labelledby="format-label" className="mt-5">
      <span id="format-label" className="block text-xs font-extrabold text-pu-mut">
        {tr('Formato', 'Format')}
      </span>
      <div className="mt-1.5 grid grid-cols-2 gap-2.5">
        {options.map((o) => {
          const active = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(o.id)}
              className={`flex min-h-[5.25rem] flex-col items-start justify-between rounded-2xl p-3 text-left transition active:scale-[0.98] ${
                active ? 'pu-btn' : 'bg-white text-pu-ink shadow-pu'
              }`}
            >
              <span>
                <span className="block text-[15px] leading-tight font-black">{o.label}</span>
                <span className={`mt-0.5 block text-xs leading-snug font-bold ${active ? 'text-[#e4d9ff]' : 'text-pu-mut'}`}>{o.hint}</span>
              </span>
              <span className="mt-2 flex gap-1" aria-hidden>
                {Array.from({ length: o.dots }, (_, i) => (
                  <i key={i} className="h-2.5 w-2.5 rounded-full bg-pu-gold" />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const Lobby: React.FC<LobbyProps> = ({
  connError,
  onStartCpu,
  onStartLocal,
  onCreateOnline,
  onJoinOnline,
  onOpenRules,
  tutorialSeen,
  onOpenTutorial,
  onResumeOnline,
}) => {
  const { teams } = useTeams();
  const [tab, setTab] = useState<Tab>('play');
  const [setup, setSetup] = useState(false);
  const [mode, setMode] = useState<GameMode>('cpu');
  const [joining, setJoining] = useState(false);
  const [bestOf, setBestOf] = useState<BestOf>(1);
  const [team1Id, setTeam1Id] = useState<string>(DEFAULT_TEAM_P1.id);
  const [team2Id, setTeam2Id] = useState<string>(DEFAULT_TEAM_P2.id);
  const [joinCode, setJoinCode] = useState<string>('');
  const [unfinished, setUnfinished] = useState(getUnfinishedMatch);
  const backRef = useRef<HTMLButtonElement>(null);
  const modeRefs = useRef<Partial<Record<GameMode, HTMLButtonElement | null>>>({});

  // Fallback sicuro se una squadra selezionata è stata rimossa dal manifest
  useEffect(() => {
    if (teams.length === 0) return;
    if (!teams.some((t) => t.id === team1Id)) setTeam1Id(teams[0].id);
    if (!teams.some((t) => t.id === team2Id)) setTeam2Id((teams[1] ?? teams[0]).id);
  }, [teams, team1Id, team2Id]);

  // Two people, two teams: only the computer may play with yours
  useEffect(() => {
    if (mode !== 'local' || team1Id !== team2Id) return;
    const other = teams.find((t) => t.id !== team1Id);
    if (other) setTeam2Id(other.id);
  }, [mode, teams, team1Id, team2Id]);

  // Il tasto indietro del telefono torna alla home, non fuori dal gioco
  useEffect(() => {
    const onPop = () => setSetup(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openSetup = (id: GameMode) => {
    setMode(id);
    setJoining(false);
    setSetup(true);
    window.history.pushState({ puSetup: true }, '');
    window.scrollTo(0, 0);
    window.setTimeout(() => backRef.current?.focus({ preventScroll: true }), 0);
  };

  const closeSetup = () => {
    if ((window.history.state as { puSetup?: boolean } | null)?.puSetup) window.history.back();
    else setSetup(false);
    window.setTimeout(() => modeRefs.current[mode]?.focus({ preventScroll: true }), 0);
  };

  const changeTab = (next: Tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };

  const teamIds: [string, string] = [team1Id, team2Id];

  /* ---------- Home ---------- */
  const home = (
    <>
      <div className="flex items-center gap-3">
        <div className="flex h-12 shrink-0 items-center justify-center rounded-2xl bg-white px-2.5 shadow-pu">
          <img src="./teams/lsdf-mix/logo.png" alt="LSDF" className="h-8 w-auto object-contain" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-black tracking-tight">Pocket Ultimate</h1>
          <p className="text-[10px] leading-tight font-extrabold tracking-wide text-pu-mut uppercase">
            ASD Libera Società del Frisbee · Rimini
          </p>
        </div>
      </div>

      {unfinished && (
        <div className="mt-4 rounded-3xl bg-emerald-100 p-3.5 text-center">
          <p className="text-sm font-extrabold text-emerald-900">
            {tr('Hai una partita online in sospeso.', 'You have an unfinished online match.')}
          </p>
          <button
            type="button"
            onClick={() => onResumeOnline(unfinished)}
            className="mt-2 h-12 w-full rounded-2xl bg-pu-mint text-base font-black text-white shadow-[0_4px_0_#1e8f68] transition active:translate-y-0.5"
          >
            {tr('Riprendi la partita', 'Resume the match')}
          </button>
          <button
            type="button"
            onClick={() => {
              clearHostedRoom();
              saveSeat(null);
              setUnfinished(null);
            }}
            className="mt-1 min-h-11 px-3 text-xs font-extrabold text-emerald-900"
          >
            {tr('No, lasciala perdere', 'No, forget it')}
          </button>
        </div>
      )}

      {!tutorialSeen && (
        <div className="mt-4">
          <TutorialInvite seen={false} onStart={onOpenTutorial} />
        </div>
      )}

      <h2 className="mt-6 mb-2.5 text-sm font-black text-pu-mut">{tr('Come vuoi giocare?', 'How do you want to play?')}</h2>
      <div className="grid gap-3">
        {MODES.map(({ id, Icon }, i) => {
          const { label, hint } = modeText(id);
          const primary = i === 0;
          return (
            <button
              key={id}
              ref={(el) => {
                modeRefs.current[id] = el;
              }}
              type="button"
              onClick={() => openSetup(id)}
              className={`flex w-full items-center gap-3.5 rounded-3xl p-4 text-left transition active:scale-[0.98] ${
                primary ? 'pu-btn' : 'bg-white text-pu-ink shadow-pu'
              }`}
            >
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-[20px] ${
                  primary ? 'bg-white/20 text-white' : 'bg-pu-purt text-pu-pur'
                }`}
              >
                <Icon className="h-7 w-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-tight font-black">{label}</span>
                <span className={`mt-0.5 block text-[13px] leading-snug font-bold ${primary ? 'text-[#e4d9ff]' : 'text-pu-mut'}`}>{hint}</span>
              </span>
              <ChevronRight className={`h-[22px] w-[22px] shrink-0 ${primary ? 'text-[#e4d9ff]' : 'text-[#b3a9cb]'}`} />
            </button>
          );
        })}
      </div>
    </>
  );

  /* ---------- Passo 2: squadre e formato ---------- */
  const joinForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (joinCode.trim()) onJoinOnline(joinCode);
      }}
      className="rounded-3xl bg-white p-4 shadow-pu"
    >
      <h2 className="text-base font-black">{tr('Hai un codice?', 'Got a code?')}</h2>
      <p className="mt-1 text-[13px] font-semibold text-pu-mut">
        {tr('Scrivilo qui (es. PU-4K9M): la squadra la scegli dopo.', 'Type it here (e.g. PU-4K9M): you’ll pick your team next.')}
      </p>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="PU-XXXX"
          aria-label={tr('Codice stanza', 'Room code')}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-12 w-full min-w-0 rounded-2xl border-2 border-pu-line bg-pu-bg px-3 text-base font-extrabold tracking-wider text-pu-ink uppercase placeholder:text-pu-mut/60 focus:border-pu-pur focus:outline-none"
        />
        <button
          type="submit"
          disabled={!joinCode.trim()}
          className="pu-btn h-12 shrink-0 rounded-2xl px-5 text-sm font-black"
        >
          {tr('Entra', 'Join')}
        </button>
      </div>
    </form>
  );

  const setupScreen = (
    <>
      <TopBar title={modeText(mode).label} onBack={closeSetup} backRef={backRef} />

      {mode === 'online' && (
        <div role="group" aria-label="Online" className="mt-1 flex gap-1 rounded-full bg-pu-tint p-1">
          {[false, true].map((join) => (
            <button
              key={String(join)}
              type="button"
              aria-pressed={joining === join}
              onClick={() => setJoining(join)}
              className={`min-h-11 flex-1 rounded-full px-2 text-sm font-extrabold transition ${
                joining === join ? 'bg-white text-pu-pur shadow' : 'text-pu-mut'
              }`}
            >
              {join ? tr('Entra con un codice', 'Join with a code') : tr('Crea stanza', 'Create room')}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4">
        {mode === 'online' && joining ? (
          joinForm
        ) : (
          <>
            <div className="grid gap-4">
              <TeamSelect
                light
                label={mode === 'online' ? tr('La tua squadra', 'Your team') : tr('Squadra 1 (tu)', 'Team 1 (you)')}
                selectedId={team1Id}
                onChange={setTeam1Id}
                takenId={mode === 'local' ? team2Id : null}
              />
              {mode !== 'online' && (
                <TeamSelect
                  light
                  label={mode === 'cpu' ? tr('Avversario (computer)', 'Opponent (computer)') : tr('Squadra 2', 'Team 2')}
                  selectedId={team2Id}
                  onChange={setTeam2Id}
                  takenId={mode === 'local' ? team1Id : null}
                />
              )}
            </div>
            <FormatPick value={bestOf} onChange={setBestOf} />
          </>
        )}

        {connError && (
          <div role="alert" className="mt-4 rounded-2xl bg-rose-100 px-3.5 py-2.5 text-sm font-extrabold text-rose-800">
            {connError}
          </div>
        )}
      </div>
    </>
  );

  const startLabel =
    mode === 'cpu'
      ? tr('Gioca', 'Play')
      : mode === 'local'
        ? tr('Gioca in due', 'Play with two')
        : tr('Crea stanza online', 'Create online room');
  const start = () =>
    mode === 'cpu'
      ? onStartCpu(SCORE_LIMIT, teamIds, bestOf)
      : mode === 'local'
        ? onStartLocal(SCORE_LIMIT, teamIds, bestOf)
        : onCreateOnline(SCORE_LIMIT, team1Id, bestOf);

  /* ---------- Schede Impara e Altro ---------- */
  const learn = (
    <>
      <TopBar title={tr('Impara', 'Learn')} />
      <TutorialInvite seen={tutorialSeen} onStart={onOpenTutorial} />
      <button
        type="button"
        onClick={onOpenRules}
        className="mt-3 flex w-full items-center gap-3.5 rounded-3xl bg-white p-4 text-left shadow-pu transition active:scale-[0.98]"
      >
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-pu-purt text-pu-pur">
          <BookOpen className="h-7 w-7" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-black">{tr('Regolamento', 'Rules')}</span>
          <span className="mt-0.5 block text-[13px] leading-snug font-bold text-pu-mut">
            {tr('Mazzi, pull, lanci, difese e tutte le 63 carte', 'Decks, pull, throws, defenses and all 63 cards')}
          </span>
        </span>
        <ChevronRight className="h-[22px] w-[22px] shrink-0 text-[#b3a9cb]" />
      </button>
    </>
  );

  const more = (
    <>
      <TopBar title={tr('Altro', 'More')} />
      <section className="rounded-3xl bg-white p-4 shadow-pu">
        <h2 className="text-base font-black">{tr('Lingua', 'Language')}</h2>
        <LanguageSwitch light className="mt-2.5" />
      </section>
      <div className="mt-3">
        <LegalCard />
      </div>
    </>
  );

  const showNav = !setup;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className={`flex-1 ${showNav ? 'pb-28' : 'pb-4'}`}>
        {setup ? setupScreen : tab === 'learn' ? learn : tab === 'more' ? more : home}
      </div>

      {setup && !(mode === 'online' && joining) && (
        <div className="sticky bottom-0 z-10 -mx-4 bg-gradient-to-t from-pu-bg from-40% to-transparent px-4 pt-7 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={start} className="pu-btn h-14 w-full rounded-2xl text-base font-black">
            {startLabel}
          </button>
        </div>
      )}

      {showNav && (
        <nav
          aria-label={tr('Navigazione', 'Navigation')}
          className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-md justify-around gap-1.5 rounded-t-[26px] bg-white px-3.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(60,40,110,0.12)]"
        >
          {(
            [
              ['play', tr('Gioca', 'Play'), Gamepad2],
              ['learn', tr('Impara', 'Learn'), GraduationCap],
              ['more', tr('Altro', 'More'), Settings],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => changeTab(id)}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-black transition ${
                tab === id ? 'bg-pu-purt text-pu-pur' : 'text-pu-mut'
              }`}
            >
              <Icon className="h-[26px] w-[26px]" />
              {label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};
