import React, { useRef, useState } from 'react';
import { Loader2, PlusCircle, Upload, X } from 'lucide-react';
import { slugifyId } from '../../admin/githubApi';
import { formatBytes, processTeamLogo, type ProcessedImage } from '../../admin/imageProcessor';
import type { TeamColors, TeamConfig, TeamDivision } from '../../teams';

interface NewTeamModalProps {
  existingIds: string[];
  initialName?: string;
  onCreate: (team: TeamConfig, logoUpload?: ProcessedImage) => void;
  onClose: () => void;
}

const ALL_DIVISIONS: TeamDivision[] = ['Open', 'Women', 'Mixed'];

const COLOR_PRESETS: Array<{ label: string; colors: TeamColors }> = [
  {
    label: 'Rosso Rimini',
    colors: {
      primary: '#dc2626',
      secondary: '#1e293b',
      accent: '#fbbf24',
      discBg: '#fef08a',
      discText: '#991b1b',
    },
  },
  {
    label: 'Verde Campo',
    colors: {
      primary: '#16a34a',
      secondary: '#14532d',
      accent: '#bef264',
      discBg: '#ecfccb',
      discText: '#14532d',
    },
  },
  {
    label: 'Fucsia Women',
    colors: {
      primary: '#db2777',
      secondary: '#4a044e',
      accent: '#fde047',
      discBg: '#fdf2f8',
      discText: '#831843',
    },
  },
  {
    label: 'Blu Notte',
    colors: {
      primary: '#2563eb',
      secondary: '#0f172a',
      accent: '#fb7185',
      discBg: '#eff6ff',
      discText: '#1e40af',
    },
  },
  {
    label: 'Arancio Sunset',
    colors: {
      primary: '#ea580c',
      secondary: '#431407',
      accent: '#2dd4bf',
      discBg: '#fff7ed',
      discText: '#9a3412',
    },
  },
];

export const NewTeamModal: React.FC<NewTeamModalProps> = ({
  existingIds,
  initialName = '',
  onCreate,
  onClose,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(initialName);
  const [idTouched, setIdTouched] = useState(false);
  const [customId, setCustomId] = useState('');
  const [shortName, setShortName] = useState('');
  const [city, setCity] = useState('Rimini');
  const [association, setAssociation] = useState('Libera Società del Frisbee');
  const [divisions, setDivisions] = useState<TeamDivision[]>(['Open']);
  const [tagline, setTagline] = useState('');
  const [colors, setColors] = useState<TeamColors>({ ...COLOR_PRESETS[0].colors });
  const [logo, setLogo] = useState<ProcessedImage | null>(null);
  const [processingLogo, setProcessingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveId = idTouched ? slugifyId(customId) : slugifyId(name);
  const idTaken = existingIds.includes(effectiveId);

  const toggleDivision = (div: TeamDivision) => {
    setDivisions((prev) => {
      if (prev.includes(div)) {
        return prev.length > 1 ? prev.filter((d) => d !== div) : prev;
      }
      return [...prev, div];
    });
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setProcessingLogo(true);
    try {
      const processed = await processTeamLogo(file);
      setLogo(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore elaborazione logo.');
    } finally {
      setProcessingLogo(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Inserisci il nome della squadra.');
      return;
    }
    if (!effectiveId) {
      setError('ID squadra non valido.');
      return;
    }
    if (idTaken) {
      setError(`Esiste già una squadra con ID "${effectiveId}". Scegline un altro.`);
      return;
    }

    const derivedShort =
      shortName.trim().toUpperCase().slice(0, 6) ||
      effectiveId.replace(/-/g, '').toUpperCase().slice(0, 5);

    const team: TeamConfig = {
      id: effectiveId,
      name: name.trim(),
      shortName: derivedShort,
      city: city.trim() || 'Rimini',
      association: association.trim() || 'Libera Società del Frisbee',
      divisions: [...divisions],
      tagline: tagline.trim(),
      colors: { ...colors },
    };

    onCreate(team, logo ?? undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <PlusCircle className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-black text-white">Nuova Squadra</h2>
              <p className="text-xs text-slate-400">
                Verrà aggiunta al manifest e (opzionalmente) al pool LSDF Mix.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Chiudi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          {/* Anteprima badge */}
          <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            {logo ? (
              <img
                src={logo.dataUrl}
                alt="Logo anteprima"
                className="h-12 w-12 shrink-0 rounded-lg bg-white/95 object-contain p-1 shadow"
              />
            ) : (
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white shadow"
                style={{
                  background: `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})`,
                }}
              >
                {(shortName.trim() || effectiveId.slice(0, 4) || 'TEAM').toUpperCase().slice(0, 6)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-black text-white">
                {name.trim() || 'Nome nuova squadra'}
              </div>
              <div className="text-[11px] text-slate-400">
                ID: <code>{effectiveId || 'nuova-squadra'}</code> · {divisions.join(', ')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
            >
              {processingLogo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {logo ? `Logo (${formatBytes(logo.sizeBytes)})` : 'Logo opz.'}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleLogoFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Nome Squadra *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Es. Cotarica Young"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                Sigla (max 6 caratteri)
              </label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="Es. CYNG"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white uppercase focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">
                ID / Cartella repo *
              </label>
              <input
                type="text"
                value={idTouched ? customId : effectiveId}
                onChange={(e) => {
                  setIdTouched(true);
                  setCustomId(e.target.value);
                }}
                placeholder="cotarica-young"
                className={`w-full rounded-xl border bg-slate-950 px-3 py-2 text-sm text-white focus:outline-none ${
                  idTaken ? 'border-rose-500' : 'border-slate-700 focus:border-amber-400'
                }`}
              />
              {idTaken && (
                <p className="mt-1 text-[11px] text-rose-300">Questo ID è già usato.</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-300">Città</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">Associazione</label>
            <input
              type="text"
              value={association}
              onChange={(e) => setAssociation(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">Divisioni</label>
            <div className="flex flex-wrap gap-2">
              {ALL_DIVISIONS.map((div) => {
                const active = divisions.includes(div);
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => toggleDivision(div)}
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
            <label className="mb-1 block text-xs font-bold text-slate-300">
              Descrizione / Tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Es. Divisione Open LSDF · Rimini"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">Palette Colori</label>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setColors({ ...preset.colors })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400/60"
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: preset.colors.primary }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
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
                  className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-[10px] font-bold text-slate-400"
                >
                  <span>{label}</span>
                  <input
                    type="color"
                    value={colors[key]}
                    onChange={(e) =>
                      setColors((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    className="h-7 w-full cursor-pointer rounded bg-transparent"
                  />
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={!name.trim() || !effectiveId || idTaken}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"
            >
              Crea Squadra
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
