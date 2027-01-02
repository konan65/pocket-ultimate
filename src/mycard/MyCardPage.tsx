import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, Download, Eraser, Hand, Loader2, Lock, Paintbrush, Scissors, Undo2 } from 'lucide-react';
import { loadCardArt } from '../art/cardArt';
import { TeamSelect } from '../components/TeamSelect';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST, getCardName } from '../engine/cards';
import type { CardTypeId } from '../engine/types';
import { tr } from '../i18n';
import { DEFAULT_TEAM_P1, useTeams } from '../teams';
import { FRAME_H, FRAME_W, findPlayer, fullMask, makeCanvas, makeSticker, openPhoto } from './cutout';
import { useMoveAndPinch } from './gestures';
import { setMyCard, type MyCard, type Place } from './store';
import { ART, CARD_H, CARD_W, drawWholeCard } from './wholeCard';

type Step = 'start' | 'frame' | 'retouch' | 'card';
interface Crop { zoom: number; x: number; y: number }
interface Draft {
  step: Step;
  photo: HTMLCanvasElement | null;
  crop: Crop;
  framed: HTMLCanvasElement | null;
  mask: HTMLCanvasElement | null;
  /** Counts the changes to the mask, which is painted in place */
  strokes: number;
  cardId: CardTypeId;
  teamId: string;
  name: string;
  painted: boolean;
  place: Place;
}

const NEW_PLACE: Place = { scale: 1, dx: 0, dy: 0 };
const NEW_DRAFT: Draft = {
  step: 'start', photo: null, crop: { zoom: 1, x: 0.5, y: 0.5 }, framed: null, mask: null, strokes: 0,
  cardId: 'huck', teamId: DEFAULT_TEAM_P1.id, name: '', painted: true, place: NEW_PLACE,
};
/** Found again after trying the card in a match; gone when the page is closed */
let kept = NEW_DRAFT;

/** The part of the photo inside the frame, in photo pixels; never outside of it. */
function frameOf(photo: HTMLCanvasElement, crop: Crop) {
  const fit = Math.min(photo.width / FRAME_W, photo.height / FRAME_H);
  const w = (FRAME_W * fit) / crop.zoom;
  const h = (FRAME_H * fit) / crop.zoom;
  const x = Math.min(photo.width - w, Math.max(0, crop.x * photo.width - w / 2));
  const y = Math.min(photo.height - h, Math.max(0, crop.y * photo.height - h / 2));
  return { x, y, w, h };
}

const CARD = 'rounded-3xl bg-white p-4 shadow-pu';
const PRIMARY = 'pu-btn flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-black';
const SECONDARY = 'flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-black text-pu-pur shadow-pu transition active:scale-[0.98]';
const LABEL = 'block text-xs font-extrabold text-pu-mut';

interface MyCardPageProps {
  onExit: () => void;
  onPlay: (teamId: string, cardId: CardTypeId) => void;
}

/** Trial: a player turns a photo into a card of their own, and plays with it. */
export const MyCardPage: React.FC<MyCardPageProps> = ({ onExit, onPlay }) => {
  const [draft, setDraft] = useState(kept);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  useEffect(() => {
    kept = draft;
  }, [draft]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [draft.step]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const photo = await openPhoto(file);
      update({ photo, crop: NEW_DRAFT.crop, step: 'frame' });
    } catch {
      setError(tr('Non riesco ad aprire questa immagine. Prova con un’altra foto.', 'This picture can’t be opened. Try another photo.'));
    }
    setBusy(false);
  };

  const cut = async () => {
    const { photo, crop } = draft;
    if (!photo) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    // Let the waiting message appear: finding the player keeps the phone busy for a moment
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    const { x, y, w, h } = frameOf(photo, crop);
    const framed = makeCanvas(FRAME_W, FRAME_H);
    const g = framed.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(photo, x, y, w, h, 0, 0, FRAME_W, FRAME_H);
    let mask: HTMLCanvasElement | null = null;
    try {
      mask = await findPlayer(photo, { x, y, w, h }, framed);
    } catch {
      // Same way out as when nobody is found
    }
    if (!mask) {
      setNotice(tr('Non ho trovato il giocatore da solo: togli lo sfondo con il dito, oppure torna indietro e inquadralo meglio.', 'The player wasn’t found automatically: rub the background away with your finger, or go back and frame them better.'));
    }
    update({ framed, mask: mask ?? fullMask(), strokes: 0, place: NEW_PLACE, step: 'retouch' });
    setBusy(false);
  };

  const sticker = useMemo(
    () => (draft.step === 'card' && draft.framed && draft.mask ? makeSticker(draft.framed, draft.mask, draft.painted) : null),
    // `strokes`: the mask is the same canvas, painted again
    [draft.step, draft.framed, draft.mask, draft.painted, draft.strokes],
  );
  const card: MyCard | null = sticker && {
    cardId: draft.cardId, teamId: draft.teamId, name: draft.name.trim(), sticker, place: draft.place,
  };

  const back = () => {
    setNotice(null);
    setError(null);
    if (draft.step === 'start') onExit();
    else update({ step: draft.step === 'card' ? 'retouch' : draft.step === 'retouch' ? 'frame' : 'start' });
  };
  const steps: Step[] = ['start', 'frame', 'retouch', 'card'];
  const titles: Record<Step, string> = {
    start: tr('Crea la tua carta', 'Make your own card'),
    frame: tr('Inquadrati', 'Frame yourself'),
    retouch: tr('Controlla il ritaglio', 'Check the cut'),
    card: tr('La tua carta', 'Your card'),
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-pu-bg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] font-pu text-pu-ink">
      <div className="mb-3 flex min-h-[3.25rem] items-center gap-2.5">
        <button type="button" onClick={back} aria-label={tr('Indietro', 'Back')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white shadow-pu transition active:scale-95">
          <ArrowLeft className="h-[22px] w-[22px]" strokeWidth={2.6} />
        </button>
        <h1 className="min-w-0 flex-1 text-2xl leading-tight font-black tracking-tight">{titles[draft.step]}</h1>
        <span className="rounded-full bg-pu-purt px-2.5 py-1 text-xs font-black text-pu-pur">{steps.indexOf(draft.step) + 1}/4</span>
      </div>

      {error && <p role="alert" className="mb-3 rounded-2xl bg-rose-100 p-3 text-sm font-bold text-rose-800">{error}</p>}
      {notice && <p role="status" className="mb-3 rounded-2xl bg-amber-100 p-3 text-sm font-bold text-amber-900">{notice}</p>}

      {draft.step === 'start' && (
        <>
          <section className={CARD}>
            <p className="text-base leading-snug font-bold">
              {tr('Carica una tua foto mentre giochi: diventi il protagonista di una carta, e poi ci giochi una partita.', 'Upload a photo of you playing: you become the star of a card, then play a match with it.')}
            </p>
            <h2 className="mt-4 text-sm font-black">{tr('Le foto che vengono meglio', 'Photos that work best')}</h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-snug font-semibold text-pu-mut">
              <li>{tr('ti si vede bene, almeno dalla vita in su', 'you can be seen well, at least from the waist up')}</li>
              <li>{tr('braccia e disco non sono tagliati fuori', 'arms and disc are not cut out of the picture')}</li>
              <li>{tr('nessuno ti sta attaccato o davanti', 'nobody is right next to you or in front')}</li>
            </ul>
          </section>
          <label className={`${PRIMARY} mt-4 cursor-pointer focus-within:outline-4 focus-within:outline-pu-gold`}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
            {draft.photo ? tr('Scegli un’altra foto', 'Pick another photo') : tr('Scegli la foto', 'Pick the photo')}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {draft.photo && (
            <button type="button" className={`${SECONDARY} mt-3`} onClick={() => update({ step: 'frame' })}>
              {tr('Continua con la foto di prima', 'Go on with the previous photo')}
            </button>
          )}
          <p className="mt-4 flex gap-2 text-[13px] leading-snug font-bold text-pu-mut">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {tr('La foto resta sul tuo telefono: non viene inviata a nessuno e sparisce quando chiudi la pagina. Usa foto tue, o di chi è d’accordo; per i minori serve il sì dei genitori.', 'The photo stays on your phone: it isn’t sent to anyone and disappears when you close the page. Use photos of yourself, or of people who agree; for minors, ask their parents.')}
            </span>
          </p>
        </>
      )}

      {draft.step === 'frame' && draft.photo && (
        <>
          <Framer photo={draft.photo} crop={draft.crop} onChange={(crop) => update({ crop })} />
          <button type="button" disabled={busy} onClick={() => void cut()} className={`${PRIMARY} mt-4`}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Scissors className="h-5 w-5" />}
            {busy ? tr('Ti sto ritagliando…', 'Cutting you out…') : tr('Ritaglia il giocatore', 'Cut out the player')}
          </button>
        </>
      )}

      {draft.step === 'retouch' && draft.framed && draft.mask && (
        <>
          <Retoucher photo={draft.framed} mask={draft.mask} onStroke={() => setDraft((d) => ({ ...d, strokes: d.strokes + 1 }))} />
          <button
            type="button"
            className={`${PRIMARY} mt-4`}
            onClick={() => {
              if (makeSticker(draft.framed!, draft.mask!, false)) {
                setNotice(null);
                update({ step: 'card' });
              } else setNotice(tr('Hai cancellato tutto: recupera il giocatore con il pennello.', 'Everything is erased: bring the player back with the brush.'));
            }}
          >
            {tr('Va bene, fammi la carta', 'Looks good, make the card')}
          </button>
        </>
      )}

      {draft.step === 'card' && card && (
        <CardEditor
          card={card}
          painted={draft.painted}
          name={draft.name}
          onChange={update}
          onPlay={() => {
            setMyCard(card);
            onPlay(card.teamId, card.cardId);
          }}
        />
      )}
    </div>
  );
};

const Framer: React.FC<{ photo: HTMLCanvasElement; crop: Crop; onChange: (crop: Crop) => void }> = ({ photo, crop, onChange }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    const { x, y, w, h } = frameOf(photo, crop);
    g.drawImage(photo, x, y, w, h, 0, 0, FRAME_W, FRAME_H);
  }, [photo, crop]);
  const gestures = useMoveAndPinch(({ dx, dy, zoom }) => {
    const { x, y, w, h } = frameOf(photo, crop);
    const k = w / ref.current!.clientWidth;
    onChange({
      zoom: Math.min(6, Math.max(1, crop.zoom * zoom)),
      x: (x + w / 2 - dx * k) / photo.width,
      y: (y + h / 2 - dy * k) / photo.height,
    });
  });
  return (
    <section className={CARD}>
      <p className="text-sm leading-snug font-bold">
        {tr('Sposta la foto con un dito e ingrandisci con due, finché ci sei solo tu, al centro.', 'Move the photo with one finger and zoom with two, until only you are in the middle.')}
      </p>
      <div className="relative mx-auto mt-3 w-full max-w-[19rem]">
        <canvas ref={ref} width={FRAME_W} height={FRAME_H} {...gestures} aria-label={tr('La tua foto', 'Your photo')} role="img" className="block w-full cursor-grab touch-none rounded-2xl bg-pu-tint" />
        <span aria-hidden className="pointer-events-none absolute inset-x-[14%] top-[6%] bottom-0 rounded-t-[45%] border-[3px] border-b-0 border-dashed border-white/80 drop-shadow" />
      </div>
      <Slider label={tr('Ingrandimento', 'Zoom')} min={1} max={6} value={crop.zoom} onChange={(zoom) => onChange({ ...crop, zoom })} />
    </section>
  );
};

const CHECKER = 'bg-[repeating-conic-gradient(#d9d3e8_0_25%,#f4f1fa_0_50%)] bg-[length:22px_22px]';

/** Rubs the background away, or brings a missing part back. */
const Retoucher: React.FC<{ photo: HTMLCanvasElement; mask: HTMLCanvasElement; onStroke: () => void }> = ({ photo, mask, onStroke }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<'erase' | 'restore'>('erase');
  const [size, setSize] = useState(44);
  const [undo, setUndo] = useState<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const layer = useMemo(() => makeCanvas(FRAME_W, FRAME_H), []);
  const show = () => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const l = layer.getContext('2d')!;
    l.globalCompositeOperation = 'copy';
    l.drawImage(mask, 0, 0, FRAME_W, FRAME_H);
    l.globalCompositeOperation = 'source-in';
    l.drawImage(photo, 0, 0);
    g.clearRect(0, 0, FRAME_W, FRAME_H);
    // What is left out stays faintly visible, to know where to bring it back from
    g.globalAlpha = 0.22;
    g.drawImage(photo, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(layer, 0, 0);
  };
  useEffect(show);

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const k = mask.width / box.width;
    const p = { x: (e.clientX - box.left) * k, y: (e.clientY - box.top) * k };
    const from = last.current ?? p;
    const g = mask.getContext('2d', { willReadFrequently: true })!;
    g.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
    g.strokeStyle = '#fff';
    g.lineCap = 'round';
    g.lineWidth = size * k;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(p.x + 0.01, p.y);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    last.current = p;
    show();
  };
  const end = () => {
    if (!last.current) return;
    last.current = null;
    onStroke();
  };
  const snapshot = () => mask.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, mask.width, mask.height);
  const tools = [
    { id: 'erase', label: tr('Cancella', 'Erase'), Icon: Eraser },
    { id: 'restore', label: tr('Recupera', 'Bring back'), Icon: Paintbrush },
  ] as const;
  return (
    <section className={CARD}>
      <p className="text-sm leading-snug font-bold">
        {tr('Passa il dito sopra quello che avanza con «Cancella», o su quello che manca (magari il disco!) con «Recupera».', 'Rub over what shouldn’t be there with “Erase”, or over what is missing (the disc, maybe!) with “Bring back”.')}
      </p>
      <canvas
        ref={ref}
        width={FRAME_W}
        height={FRAME_H}
        role="img"
        aria-label={tr('Il ritaglio', 'The cut')}
        className={`mx-auto mt-3 block w-full max-w-[19rem] cursor-crosshair touch-none rounded-2xl ${CHECKER}`}
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const before = snapshot();
          setUndo((u) => [...u.slice(-7), before]);
          last.current = null;
          paint(e);
        }}
        onPointerMove={(e) => {
          if (e.isPrimary && last.current) paint(e);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <div className="mt-3 flex gap-2">
        {tools.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            onClick={() => setTool(id)}
            className={`flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl text-sm font-black ${tool === id ? 'bg-pu-pur text-white' : 'bg-pu-purt text-pu-pur'}`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={!undo.length}
          aria-label={tr('Annulla l’ultimo ritocco', 'Undo the last change')}
          onClick={() => {
            mask.getContext('2d', { willReadFrequently: true })!.putImageData(undo[undo.length - 1], 0, 0);
            setUndo((u) => u.slice(0, -1));
            onStroke();
          }}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-pu-purt text-pu-pur disabled:opacity-40"
        >
          <Undo2 className="h-5 w-5" />
        </button>
      </div>
      <Slider label={tr('Grandezza del pennello', 'Brush size')} min={12} max={90} value={size} onChange={setSize} />
    </section>
  );
};

const CardEditor: React.FC<{
  card: MyCard;
  painted: boolean;
  name: string;
  onChange: (patch: Partial<Draft>) => void;
  onPlay: () => void;
}> = ({ card, painted, name, onChange, onPlay }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { getTeamById } = useTeams();
  const team = getTeamById(card.teamId);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    loadCardArt().then(() => mounted && setReady(true), () => mounted && setFailed(true));
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (ready) drawWholeCard(ref.current!.getContext('2d')!, card, team);
  });
  const { place } = card;
  const gestures = useMoveAndPinch(({ dx, dy, zoom }) => {
    // From the screen to the space the card is drawn in, about 900 points across the picture
    const k = ((CARD_W / ref.current!.clientWidth) * 900) / ART.w;
    const keep = (v: number) => Math.min(420, Math.max(-420, v));
    onChange({ place: { scale: Math.min(2.5, Math.max(0.4, place.scale * zoom)), dx: keep(place.dx + dx * k), dy: keep(place.dy + dy * k) } });
  });

  const save = () => {
    ref.current!.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'pocket-ultimate-carta.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        // Closing the share sheet is not an error
        await navigator.share({ files: [file] }).catch(() => {});
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, 'image/png');
  };

  const field = 'mt-1.5 h-12 w-full rounded-2xl border-2 border-pu-line bg-white px-3 text-base font-bold text-pu-ink';
  return (
    <>
      <div className="relative mx-auto w-full max-w-[17rem]">
        <canvas
          ref={ref}
          width={CARD_W}
          height={CARD_H}
          {...gestures}
          role="img"
          aria-label={tr(`La tua carta: ${getCardName(card.cardId)}`, `Your card: ${getCardName(card.cardId)}`)}
          className="block w-full cursor-grab touch-none rounded-[21px] bg-white shadow-[0_14px_34px_rgba(60,40,110,0.28)]"
        />
        {!ready && (
          <span className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-bold text-pu-mut">
            {failed ? tr('Non riesco a scaricare i disegni: controlla la connessione e ricarica.', 'The drawings can’t be downloaded: check your connection and reload.') : <Loader2 className="h-8 w-8 animate-spin" />}
          </span>
        )}
      </div>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs font-bold text-pu-mut">
        <Hand className="h-4 w-4 shrink-0" />
        {tr('Spostati e ingrandisciti con le dita, direttamente sulla carta', 'Move and resize yourself with your fingers, right on the card')}
      </p>

      <section className={`${CARD} mt-4 space-y-4`}>
        <label className="block">
          <span className={LABEL}>{tr('Quale carta vuoi essere?', 'Which card do you want to be?')}</span>
          <select value={card.cardId} onChange={(e) => onChange({ cardId: e.target.value as CardTypeId })} className={field}>
            <optgroup label={tr('Attacco', 'Offense')}>
              {ALL_OFFENSE_CARD_LIST.map(({ id }) => <option key={id} value={id}>{getCardName(id)}</option>)}
            </optgroup>
            <optgroup label={tr('Difesa', 'Defense')}>
              {ALL_DEFENSE_CARD_LIST.map(({ id }) => <option key={id} value={id}>{getCardName(id)}</option>)}
            </optgroup>
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{tr('Il tuo nome o soprannome', 'Your name or nickname')}</span>
          <input value={name} maxLength={14} onChange={(e) => onChange({ name: e.target.value })} placeholder={tr('Scrivilo qui', 'Type it here')} autoComplete="off" className={field} />
        </label>
        <TeamSelect light label={tr('La tua squadra', 'Your team')} selectedId={card.teamId} onChange={(teamId) => onChange({ teamId })} />
        <div role="group" aria-labelledby="style-label">
          <span id="style-label" className={LABEL}>{tr('Stile', 'Style')}</span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {([[true, tr('Dipinto', 'Painted')], [false, tr('Foto', 'Photo')]] as const).map(([value, label]) => (
              <button key={label} type="button" aria-pressed={painted === value} onClick={() => onChange({ painted: value })} className={`h-12 rounded-2xl text-sm font-black ${painted === value ? 'bg-pu-pur text-white' : 'bg-pu-purt text-pu-pur'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <Slider label={tr('Grandezza', 'Size')} min={0.4} max={2.5} value={place.scale} onChange={(scale) => onChange({ place: { ...place, scale } })} />
      </section>

      <button type="button" disabled={!ready} onClick={onPlay} className={`${PRIMARY} mt-4`}>
        {tr('Gioca con la tua carta', 'Play with your card')}
      </button>
      <p className="mt-2 text-center text-xs leading-snug font-bold text-pu-mut">
        {tr('Partita contro il computer: ce l’hai in mano dall’inizio. La vedi solo tu.', 'A match against the computer: it’s in your opening hand. Only you can see it.')}
      </p>
      <button type="button" disabled={!ready} onClick={save} className={`${SECONDARY} mt-3`}>
        <Download className="h-5 w-5" />
        {tr('Salva o condividi la carta', 'Save or share the card')}
      </button>
    </>
  );
};

const Slider: React.FC<{ label: string; min: number; max: number; value: number; onChange: (value: number) => void }> = ({ label, min, max, value, onChange }) => (
  <label className="mt-3 block first:mt-0">
    <span className={LABEL}>{label}</span>
    <input type="range" min={min} max={max} step={(max - min) / 200} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 h-11 w-full accent-pu-pur" />
  </label>
);
