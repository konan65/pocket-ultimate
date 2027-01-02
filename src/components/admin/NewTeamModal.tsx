import React, { useRef, useState } from 'react';
import { Loader2, PlusCircle, ScanFace, Upload, X } from 'lucide-react';
import { slugifyId } from '../../admin/slug';
import { formatBytes, processTeamLogo, type ProcessedImage } from '../../admin/imageProcessor';
import { deriveTeamColors, type TeamColors, type TeamConfig, type TeamDivision } from '../../teams';
import { TeamColorFields } from './TeamColorFields';

interface NewTeamModalProps {
  existingIds: string[];
  initialName?: string;
  onCreate: (team: TeamConfig, logoUpload?: ProcessedImage, teamPhoto?: File) => void;
  onClose: () => void;
}

const ALL_DIVISIONS: TeamDivision[] = ['Open', 'Women', 'Mixed'];

const COLOR_PRESETS: Array<{ label: string; colors: TeamColors }> = [
  { label: 'Rosso Rimini', colors: deriveTeamColors('#dc2626', '#1e293b') },
  { label: 'Verde Campo', colors: deriveTeamColors('#16a34a', '#14532d') },
  { label: 'Fucsia', colors: deriveTeamColors('#db2777', '#4a044e') },
  { label: 'Blu Notte', colors: deriveTeamColors('#2563eb', '#0f172a') },
  { label: 'Arancio Sunset', colors: deriveTeamColors('#ea580c', '#431407') },
];

export const NewTeamModal: React.FC<NewTeamModalProps> = ({
  existingIds,
  initialName = '',
  onCreate,
  onClose,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [teamPhoto, setTeamPhoto] = useState<File | null>(null);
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

    onCreate(team, logo ?? undefined, teamPhoto ?? undefined);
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
                Comparirà nel gioco dopo il salvataggio.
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
                ID *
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
            <label className="block text-xs font-bold text-slate-300">Colori squadra</label>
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
                    style={{
                      background: `linear-gradient(90deg, ${preset.colors.primary} 50%, ${preset.colors.secondary} 50%)`,
                    }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
            <TeamColorFields colors={colors} onChange={setColors} />
          </div>

          <div>
            <span className="mb-1 block text-xs font-bold text-slate-300">Foto di squadra (opzionale)</span>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex w-full items-center gap-3 rounded-xl border border-dashed border-slate-700 bg-slate-950 px-3 py-2.5 text-left hover:border-amber-400/60"
            >
              <ScanFace className="h-5 w-5 shrink-0 text-amber-400" />
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-white">
                  {teamPhoto ? teamPhoto.name : 'Scegli la foto'}
                </span>
                <span className="block text-[11px] text-slate-400">
                  Nel prossimo passo trovi i volti da mettere sulle carte.
                </span>
              </span>
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setTeamPhoto(file);
                e.target.value = '';
              }}
            />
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
              {teamPhoto ? 'Crea e scegli i volti' : 'Crea Squadra'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
