import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Loader2, ScanFace, Upload, X } from 'lucide-react';
import { canvasToPng, loadPhotoCanvas, type ProcessedImage } from '../../admin/imageProcessor';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST, getCardName } from '../../engine/cards';
import type { CardTypeId } from '../../engine/types';
import { makeFaceSticker, SMALL_FACE } from '../../faces/cutout';
import { assignCards, shuffledCards } from '../../faces/deal';
import { findFaces, type Face } from '../../faces/detect';
import { loadVision, type Vision } from '../../faces/vision';
import { normalizeCardArtEntries, type TeamConfig } from '../../teams';
import { PaintedCard } from '../PaintedCard';

export interface TeamFace {
  image: ProcessedImage;
  playerName: string;
  cards: CardTypeId[];
}

interface TeamFacesModalProps {
  team: TeamConfig;
  /** Foto già scelta creando la squadra */
  initialPhoto?: File;
  onConfirm: (faces: TeamFace[], replaceOld: boolean) => void;
  onClose: () => void;
}

interface Item {
  id: string;
  face: Face;
  name: string;
  /** Va sulle carte: no per allenatori, passanti e falsi volti */
  use: boolean;
  /** Scelte a mano; vuoto vuol dire a caso */
  cards: CardTypeId[];
  image?: ProcessedImage;
}

interface Photo {
  canvas: HTMLCanvasElement;
  url: string;
}

const DECKS = [
  { label: 'Attacco', cards: ALL_OFFENSE_CARD_LIST.map((c) => c.id) },
  { label: 'Difesa', cards: ALL_DEFENSE_CARD_LIST.map((c) => c.id) },
];

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Dalla foto di squadra alle carte: trova i volti e li assegna. Nome e carte si possono scegliere. */
export const TeamFacesModal: React.FC<TeamFacesModalProps> = ({ team, initialPhoto, onConfirm, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const visionRef = useRef<Vision | null>(null);
  /** Cambia a ogni nuova foto e alla chiusura: il lavoro vecchio si ferma */
  const runRef = useRef(0);
  const timers = useRef(new Map<string, number>());
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [deck, setDeck] = useState(() => shuffledCards());
  const [replaceOld, setReplaceOld] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patch = (id: string, change: Partial<Item>) =>
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const openPhoto = async (file: File | undefined) => {
    if (!file) return;
    const run = (runRef.current += 1);
    const stopped = () => runRef.current !== run;
    setError(null);
    setItems([]);
    setSelectedId(null);
    setBusy('Preparo il riconoscimento… la prima volta scarica circa 20 MB');
    try {
      const canvas = await loadPhotoCanvas(file);
      if (stopped()) return;
      setPhoto({ canvas, url: URL.createObjectURL(file) });
      const vision = await loadVision().catch(() => {
        throw new Error('Non riesco a scaricare il riconoscimento dei volti. Controlla la connessione e riprova.');
      });
      if (stopped()) return;
      visionRef.current = vision;
      setBusy('Cerco i volti…');
      await new Promise((resolve) => setTimeout(resolve));
      const faces = await findFaces(canvas).catch((e: unknown) => {
        console.error(e);
        throw new Error('La ricerca dei volti non è riuscita. Ricarica la pagina e riprova.');
      });
      if (stopped()) return;
      const found: Item[] = faces.map((face) => ({ id: crypto.randomUUID(), face, name: '', use: true, cards: [] }));
      setItems(found);
      if (found.length === 0) setError('Nessun volto trovato: tocca i volti nella foto per aggiungerli.');
      for (const [i, { id, face }] of found.entries()) {
        setBusy(`Ritaglio i volti… ${i + 1} di ${found.length}`);
        await new Promise((resolve) => setTimeout(resolve));
        if (stopped()) return;
        const { sticker, sure } = makeFaceSticker(vision, canvas, face);
        const image = canvasToPng(sticker);
        // Sui volti sgranati il giudizio non è affidabile: restano in uso
        const use = sure || face.size < SMALL_FACE;
        // Nel frattempo può essere stato corretto a mano
        setItems((prev) => prev.map((item) => (item.id === id && item.face === face ? { ...item, image, use: item.use && use } : item)));
      }
    } catch (e) {
      if (!stopped()) setError(errorText(e, 'Impossibile leggere la foto.'));
    } finally {
      if (!stopped()) setBusy(null);
    }
  };

  const openRef = useRef(openPhoto);
  useEffect(() => {
    if (initialPhoto) void openRef.current(initialPhoto);
    const pending = timers.current;
    return () => {
      runRef.current += 1;
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, [initialPhoto]);

  const photoUrl = photo?.url;
  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  /** Sposta o ridimensiona, e rifà il ritaglio appena ci si ferma */
  const moveFace = (id: string, face: Face) => {
    patch(id, { face, image: undefined });
    window.clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      window.setTimeout(() => {
        if (!visionRef.current || !photo) return;
        try {
          patch(id, { image: canvasToPng(makeFaceSticker(visionRef.current, photo.canvas, face).sticker) });
        } catch (e) {
          setError(errorText(e, 'Ritaglio non riuscito.'));
        }
      }, 200),
    );
  };

  const pointIn = (e: React.PointerEvent | React.MouseEvent, box: DOMRect) => ({
    x: ((e.clientX - box.left) / box.width) * (photo?.canvas.width ?? 0),
    y: ((e.clientY - box.top) / box.height) * (photo?.canvas.height ?? 0),
  });

  const addFace = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!photo || !visionRef.current || e.target !== e.currentTarget) return;
    const sizes = items.map((item) => item.face.size).sort((a, b) => a - b);
    const size = sizes[Math.floor(sizes.length / 2)] ?? photo.canvas.width / 8;
    const id = crypto.randomUUID();
    const face: Face = { ...pointIn(e, e.currentTarget.getBoundingClientRect()), size, roll: 0, score: 1 };
    setItems((prev) => [...prev, { id, face, name: '', use: true, cards: [] }]);
    setSelectedId(id);
    setError(null);
    moveFace(id, face);
  };

  const selected = items.find((item) => item.id === selectedId);
  const hands = useMemo(
    () =>
      assignCards(
        items,
        deck,
        (card) => normalizeCardArtEntries(team.cardArt?.[card]).filter((e) => !(replaceOld && e.face)).length,
      ),
    [items, deck, team.cardArt, replaceOld],
  );
  const hasOldFaces = Object.values(team.cardArt ?? {}).some((spec) => normalizeCardArtEntries(spec).some((e) => e.face));
  const chosen = items.flatMap((item, i) => (item.use ? [{ ...item, cards: hands[i] }] : []));
  const cardCount = new Set(chosen.flatMap((item) => item.cards)).size;
  const waiting = busy !== null || chosen.some((item) => !item.image);

  const confirm = () =>
    onConfirm(
      chosen.flatMap(({ image, name, cards }) => (image ? [{ image, playerName: name.trim(), cards }] : [])),
      replaceOld,
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-sm sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Volti dalla foto di squadra"
        className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ScanFace className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <h2 className="text-base font-black text-white">Volti sulle carte · {team.name}</h2>
              <p className="text-xs text-slate-400">
                La foto resta su questo dispositivo: si salvano solo i volti con la spunta.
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

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void openPhoto(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          {!photo && !busy && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950/60 px-4 py-12 text-center hover:border-amber-400/60"
            >
              <Upload className="h-7 w-7 text-amber-400" />
              <span className="text-sm font-black text-white">Scegli la foto di squadra</span>
              <span className="text-xs text-slate-400">
                Meglio l’originale, non quella passata da una chat: i volti vengono più nitidi.
              </span>
            </button>
          )}

          {photo && (
            <>
              <div className="relative overflow-hidden rounded-xl bg-slate-950 select-none">
                <img src={photo.url} alt="Foto di squadra" className="block w-full" draggable={false} />
                <div className="absolute inset-0 cursor-crosshair" onClick={addFace}>
                  {items.map((item, i) => {
                    const { x, y, size, roll } = item.face;
                    const active = item.id === selectedId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Volto ${i + 1}${item.name ? `: ${item.name}` : ''}`}
                        onClick={() => setSelectedId(item.id)}
                        onPointerDown={(e) => {
                          const box = e.currentTarget.parentElement!.getBoundingClientRect();
                          const p = pointIn(e, box);
                          dragRef.current = active ? { id: item.id, dx: x - p.x, dy: y - p.y } : null;
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          const drag = dragRef.current;
                          if (!drag || drag.id !== item.id) return;
                          const p = pointIn(e, e.currentTarget.parentElement!.getBoundingClientRect());
                          const next = { ...item.face, x: p.x + drag.dx, y: p.y + drag.dy };
                          if (Math.hypot(next.x - x, next.y - y) > size * 0.03) moveFace(item.id, next);
                        }}
                        onPointerUp={() => (dragRef.current = null)}
                        onPointerCancel={() => (dragRef.current = null)}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[45%] border-2 ${
                          active
                            ? 'z-10 cursor-move touch-none border-amber-400 ring-2 ring-slate-950/70'
                            : item.use
                              ? 'border-emerald-400'
                              : 'border-white/60 opacity-60'
                        }`}
                        style={{
                          left: `${(x / photo.canvas.width) * 100}%`,
                          top: `${(y / photo.canvas.height) * 100}%`,
                          width: `${((size * 1.4) / photo.canvas.width) * 100}%`,
                          height: `${((size * 1.7) / photo.canvas.height) * 100}%`,
                          rotate: `${roll}rad`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {selected ? (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-amber-400/40 bg-slate-950/70 px-3 py-2 text-xs font-bold text-slate-200">
                  <span>Trascina il cerchio per spostarlo</span>
                  <label className="flex items-center gap-2">
                    Grandezza
                    <input
                      type="range"
                      min={Math.log(photo.canvas.width / 200)}
                      max={Math.log(photo.canvas.width / 1.5)}
                      step={0.02}
                      value={Math.log(selected.face.size)}
                      onChange={(e) => moveFace(selected.id, { ...selected.face, size: Math.exp(Number(e.target.value)) })}
                      className="w-28 accent-amber-400"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Inclinazione
                    <input
                      type="range"
                      min={-0.8}
                      max={0.8}
                      step={0.02}
                      value={selected.face.roll}
                      onChange={(e) => moveFace(selected.id, { ...selected.face, roll: Number(e.target.value) })}
                      className="w-28 accent-amber-400"
                    />
                  </label>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Tocca un volto per correggerlo, o un punto vuoto per aggiungerne uno che manca.
                </p>
              )}
            </>
          )}

          {busy && (
            <div role="status" className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              {busy}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          {photo && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-sm font-black text-white">
                {chosen.length} di {items.length} volti sulle carte
              </span>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Cambia foto
              </button>
              <button
                type="button"
                disabled={items.length === 0}
                onClick={() => setDeck(shuffledCards())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                <Dices className="h-3.5 w-3.5" />
                Rimescola quelle a caso
              </button>
            </div>
          )}

          {photo && hasOldFaces && (
            <label className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <input
                type="checkbox"
                checked={replaceOld}
                onChange={(e) => setReplaceOld(e.target.checked)}
                className="h-5 w-5 accent-amber-400"
              />
              Sostituisci i volti già presenti in questa squadra
            </label>
          )}

          {photo && items.length > 0 && (
            <p className="text-xs text-slate-400">
              Togli la spunta a chi non gioca; i volti incerti partono senza. Nome e carta sono facoltativi: chi non ha una carta scelta ne riceve a caso.
            </p>
          )}

          <ul className="space-y-2">
            {items.map((item, i) => (
              <li
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border p-2.5 ${
                  item.id === selectedId ? 'border-amber-400/70 bg-slate-950' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.use}
                  onChange={(e) => patch(item.id, { use: e.target.checked })}
                  aria-label={`Usa il volto ${i + 1}`}
                  className="mt-7 h-6 w-6 shrink-0 accent-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  aria-label={`Mostra il volto ${i + 1} nella foto`}
                  className={`flex h-20 w-[66px] shrink-0 items-center justify-center ${item.use ? '' : 'opacity-40 grayscale'}`}
                >
                  {item.image ? (
                    <img src={item.image.dataUrl} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                  )}
                </button>
                {!item.use && <p className="self-center text-xs font-bold text-slate-500">Non usato</p>}
                <div className={item.use ? 'min-w-0 flex-1 space-y-2' : 'hidden'}>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => patch(item.id, { name: e.target.value })}
                      maxLength={30}
                      placeholder="Nome (facoltativo)"
                      aria-label={`Nome del volto ${i + 1}`}
                      className="w-40 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <select
                      value=""
                      onChange={(e) => patch(item.id, { cards: [...item.cards, e.target.value as CardTypeId] })}
                      aria-label={`Aggiungi una carta al volto ${i + 1}`}
                      className="w-40 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-bold text-slate-200 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="" disabled>
                        {item.cards.length > 0 ? 'Aggiungi un’altra carta…' : 'A caso · scegli tu…'}
                      </option>
                      {DECKS.map((deck) => (
                        <optgroup key={deck.label} label={deck.label}>
                          {deck.cards
                            .filter((id) => !item.cards.includes(id))
                            .map((id) => (
                              <option key={id} value={id}>
                                {getCardName(id)}
                                {items.some((other) => other.cards.includes(id)) ? ' (già usata)' : ''}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  {item.face.size < SMALL_FACE && (
                    <p className="text-[11px] font-semibold text-amber-300">
                      Volto piccolo: sulla carta verrà sgranato. Meglio una foto più grande o più da vicino.
                    </p>
                  )}
                  {hands[i].length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {hands[i].map((id) => (
                        <div key={id} className="relative w-24 overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
                          <div className="h-[72px]">
                            <PaintedCard cardId={id} team={team} face={item.image?.dataUrl} />
                          </div>
                          <div className="truncate px-1.5 py-1 text-[10px] font-bold text-slate-200">{getCardName(id)}</div>
                          {item.cards.length > 0 && (
                          <button
                            type="button"
                            onClick={() => patch(item.id, { cards: item.cards.filter((c) => c !== id) })}
                            aria-label={`Togli ${getCardName(id)}`}
                            className="absolute top-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/85 text-white hover:bg-rose-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <p className="mr-auto max-w-sm text-[11px] text-slate-400">
            Le carte le vede chiunque giochi: metti solo chi è d’accordo.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            {initialPhoto ? 'Salta' : 'Annulla'}
          </button>
          <button
            type="button"
            disabled={waiting || chosen.length === 0}
            onClick={confirm}
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"
          >
            {cardCount > 0 ? `Metti su ${cardCount} ${cardCount === 1 ? 'carta' : 'carte'}` : 'Metti sulle carte'}
          </button>
        </div>
      </div>
    </div>
  );
};
