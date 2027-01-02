import React, { useEffect, useId, useRef, useState } from 'react';
import { tr } from '../i18n';
import { Camera, Check, ChevronDown, Sparkles } from 'lucide-react';
import {
  countTeamCustomCards,
  isComingSoon,
  useTeams,
  type TeamConfig,
  type TeamDivision,
} from '../teams';

type DivisionFilter = 'Tutte' | TeamDivision;

const DIVISION_FILTERS: DivisionFilter[] = ['Tutte', 'Open', 'Women', 'Mixed'];

const DIVISION_BADGE_STYLE: Record<TeamDivision, string> = {
  Open: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  Women: 'bg-pink-500/20 text-pink-200 border-pink-400/40',
  Mixed: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
};

const DIVISION_BADGE_LIGHT: Record<TeamDivision, string> = {
  Open: 'bg-sky-100 text-sky-800 border-sky-200',
  Women: 'bg-pink-100 text-pink-800 border-pink-200',
  Mixed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const TeamAvatar: React.FC<{ team: TeamConfig }> = ({ team }) =>
  team.logo ? (
    <img
      src={team.logo}
      alt=""
      className="h-10 w-10 shrink-0 rounded-lg bg-white/95 object-contain p-0.5 shadow"
    />
  ) : (
    <div
      aria-hidden
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-black text-white shadow"
      style={{
        background: `linear-gradient(135deg, ${team.colors.primary}, ${team.colors.secondary})`,
      }}
    >
      {team.shortName}
    </div>
  );

/** Logo, name, divisions and number of team photos: same row in the field and in the menu. */
const TeamRow: React.FC<{ team: TeamConfig; light?: boolean }> = ({ team, light = false }) => {
  const { teams } = useTeams();
  const customCount = countTeamCustomCards(team, teams);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <TeamAvatar team={team} />
      <span className="min-w-0 flex-1">
        <span className={`flex items-center gap-1.5 text-sm leading-tight font-extrabold ${light ? 'text-pu-ink' : 'text-white'}`}>
          {team.name}
          {team.isMixTeam && <Sparkles className={`h-3.5 w-3.5 shrink-0 ${light ? 'text-pu-pur' : 'text-amber-300'}`} />}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold">
          {team.isMixTeam ? (
            <span className={`rounded border px-1.5 py-0.5 ${light ? 'border-cyan-200 bg-cyan-100 text-cyan-800' : 'border-cyan-400/40 bg-cyan-500/20 text-cyan-200'}`}>
              {tr('Mix foto LSDF', 'LSDF photo mix')}
            </span>
          ) : (
            team.divisions.map((div) => (
              <span key={div} className={`rounded border px-1.5 py-0.5 ${(light ? DIVISION_BADGE_LIGHT : DIVISION_BADGE_STYLE)[div]}`}>
                {div}
              </span>
            ))
          )}
          {customCount > 0 && (
            <span
              className={`inline-flex items-center gap-1 px-1 ${light ? 'text-pu-mut' : 'text-slate-300'}`}
              title={tr('Carte con foto della squadra', 'Cards with team photos')}
            >
              <Camera className={`h-3 w-3 ${light ? 'text-pu-pur' : 'text-amber-300'}`} />
              {customCount}/23
            </span>
          )}
        </span>
      </span>
    </span>
  );
};

/** A team still to be revealed: nothing here says which one it is. */
const ComingSoonRow: React.FC<{ light?: boolean }> = ({ light = false }) => (
  <button
    type="button"
    role="option"
    aria-selected={false}
    disabled
    className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left ${light ? 'border-pu-line bg-pu-bg' : 'border-slate-800 bg-black'}`}
  >
    <span
      aria-hidden
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl font-black ${light ? 'bg-pu-tint text-pu-mut' : 'bg-slate-900 text-slate-500'}`}
    >
      ?
    </span>
    <span className={`min-w-0 flex-1 text-sm font-extrabold ${light ? 'text-pu-mut' : 'text-slate-400'}`}>
      {tr('Squadra misteriosa', 'Mystery team')}
    </span>
    <span className={`shrink-0 rounded px-2 py-1 text-[11px] font-black uppercase ${light ? 'bg-pu-gold text-pu-ink' : 'bg-amber-400 text-slate-950'}`}>
      Coming soon
    </span>
  </button>
);

interface TeamSelectProps {
  label: string;
  selectedId: string;
  onChange: (id: string) => void;
  /** Team of the other player: shown, but it can't be picked */
  takenId?: string | null;
  /** Tema chiaro del menu */
  light?: boolean;
}

/** Drop-down menu to pick a team, usable with touch, mouse and keyboard. */
export const TeamSelect: React.FC<TeamSelectProps> = ({
  label,
  selectedId,
  onChange,
  takenId = null,
  light = false,
}) => {
  const { teams } = useTeams();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<DivisionFilter>('Tutte');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const labelId = useId();

  const selected = teams.find((t) => t.id === selectedId) ?? teams[0];
  const comingSoon = teams.filter((team) => isComingSoon(team.id));
  const visibleTeams = teams.filter(
    (team) => !isComingSoon(team.id) && (filter === 'Tutte' || team.isMixTeam || team.divisions.includes(filter)),
  );

  const getOptions = () =>
    Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled)') ?? []);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // Bring the whole menu on screen, then start from the current team
    panelRef.current?.scrollIntoView({ block: 'nearest' });
    const options = getOptions();
    (options.find((o) => o.ariaSelected === 'true') ?? options[0])?.focus({ preventScroll: true });

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const options = getOptions();
    const current = options.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? options.length - 1
          : (current + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  };

  if (!selected) return null;

  return (
    <div ref={rootRef} className="relative space-y-1.5">
      <span id={labelId} className={`block text-xs font-extrabold ${light ? 'text-pu-mut' : 'text-slate-300'}`}>
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected.name}`}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={
          light
            ? `flex min-h-14 w-full items-center gap-2.5 rounded-2xl border-2 bg-white p-2.5 text-left shadow-pu transition ${
                open ? 'border-pu-pur' : 'border-transparent hover:border-pu-purt'
              }`
            : `flex w-full items-center gap-2.5 rounded-xl border bg-slate-950/75 p-2.5 text-left transition ${
                open ? 'border-amber-400' : 'border-slate-600 hover:border-slate-400'
              }`
        }
      >
        <TeamRow team={selected} light={light} />
        <ChevronDown
          className={`h-5 w-5 shrink-0 transition ${light ? 'text-pu-pur' : 'text-amber-300'} ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          onKeyDown={handleKeyDown}
          className={`absolute inset-x-0 top-full z-30 mt-1.5 scroll-my-3 overflow-hidden rounded-2xl border shadow-2xl ${light ? 'border-pu-line bg-white' : 'border-slate-600 bg-slate-900'}`}
        >
          <div role="group" className={`flex gap-1.5 border-b p-2 ${light ? 'border-pu-line' : 'border-slate-700'}`} aria-label={tr('Filtra per divisione', 'Filter by division')}>
            {DIVISION_FILTERS.map((div) => (
              <button
                key={div}
                type="button"
                aria-pressed={filter === div}
                onClick={() => setFilter(div)}
                className={`h-9 flex-1 rounded-lg text-xs font-bold transition ${
                  filter === div
                    ? light
                      ? 'bg-pu-pur text-white'
                      : 'bg-amber-400 text-slate-950'
                    : light
                      ? 'bg-pu-bg text-pu-ink hover:bg-pu-tint'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {div === 'Tutte' ? tr('Tutte', 'All') : div}
              </button>
            ))}
          </div>
          <div
            role="listbox"
            aria-labelledby={labelId}
            className="max-h-[min(20rem,55dvh)] overflow-y-auto overscroll-contain p-1.5"
          >
            {visibleTeams.map((team) => {
              const active = team.id === selected.id;
              const taken = team.id === takenId && !active;
              return (
                <button
                  key={team.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={taken}
                  onClick={() => {
                    onChange(team.id);
                    close();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg p-2 text-left transition focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                    light
                      ? `focus-visible:outline-pu-pur ${active ? 'bg-pu-purt' : taken ? 'opacity-50' : 'hover:bg-pu-bg'}`
                      : `focus-visible:outline-amber-400 ${active ? 'bg-slate-800' : taken ? 'opacity-50' : 'hover:bg-slate-800/70'}`
                  }`}
                >
                  <TeamRow team={team} light={light} />
                  {taken && (
                    <span className={`shrink-0 rounded px-2 py-1 text-[11px] font-bold ${light ? 'bg-pu-tint text-pu-ink' : 'bg-slate-700 text-white'}`}>
                      {tr('Già scelta', 'Taken')}
                    </span>
                  )}
                  {active && <Check className={`h-5 w-5 shrink-0 ${light ? 'text-pu-pur' : 'text-amber-300'}`} />}
                </button>
              );
            })}
            {comingSoon.map((team) => (
              <ComingSoonRow key={team.id} light={light} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
