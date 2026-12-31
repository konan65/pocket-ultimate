import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Sparkles, UploadCloud, X } from 'lucide-react';
import type { CardTypeId } from '../../engine/types';
import { formatBytes, processCardPhoto, type ProcessedImage } from '../../admin/imageProcessor';

interface PhotoUploadModalProps {
  teamName: string;
  cardId: CardTypeId;
  cardName: string;
  deck: 'offense' | 'defense';
  onConfirm: (payload: { image: ProcessedImage; playerName: string }) => void;
  onClose: () => void;
}

export const PhotoUploadModal: React.FC<PhotoUploadModalProps> = ({
  teamName,
  cardId,
  cardName,
  deck,
  onConfirm,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [cartoonize, setCartoonize] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processed, setProcessed] = useState<ProcessedImage | null>(null);
  const [playerName, setPlayerName] = useState('');

  // Ricalcola istantaneamente l'anteprima quando cambia il file o il toggle Cartoon
  useEffect(() => {
    if (!sourceFile) return;
    let cancelled = false;
    setError(null);
    setProcessing(true);
    processCardPhoto(sourceFile, { cartoonize })
      .then((result) => {
        if (!cancelled) setProcessed(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setProcessed(null);
          setError(err instanceof Error ? err.message : 'Errore elaborazione immagine.');
        }
      })
      .finally(() => {
        if (!cancelled) setProcessing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceFile, cartoonize]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setSourceFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!processed) return;
    onConfirm({ image: processed, playerName: playerName.trim() });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ImagePlus
              className={`h-5 w-5 ${deck === 'offense' ? 'text-rose-400' : 'text-sky-400'}`}
            />
            <div>
              <h2 className="text-base font-black text-white">
                Aggiungi foto — {cardName}
              </h2>
              <p className="text-xs text-slate-400">
                Squadra: {teamName} · ID: <code>{cardId}</code>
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Cartoon toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5">
            <span className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
              <Sparkles className="h-4 w-4 text-amber-300" />
              Stile Cartoon (come Giorgio)
            </span>
            <input
              type="checkbox"
              checked={cartoonize}
              onChange={(e) => setCartoonize(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
          </label>

          {/* Dropzone / Preview */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`relative overflow-hidden rounded-xl border-2 border-dashed transition ${
              dragging
                ? 'border-amber-400 bg-amber-400/10'
                : 'border-slate-700 bg-slate-950/70 hover:border-slate-600'
            }`}
          >
            {processed ? (
              <div className="relative">
                <div className="aspect-[4/3] w-full bg-slate-950">
                  <img
                    src={processed.dataUrl}
                    alt="Anteprima carta"
                    className={`h-full w-full object-cover object-[50%_20%] transition ${
                      processing ? 'opacity-60' : ''
                    }`}
                  />
                </div>
                {processing && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-950/40">
                    <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
                  </div>
                )}
                {playerName.trim() && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-slate-950/85 px-2 py-0.5 text-xs font-black tracking-wide text-white uppercase ring-1 ring-white/20">
                    {playerName.trim()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="absolute right-2 top-2 rounded-lg bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-slate-200 ring-1 ring-white/20 hover:bg-slate-800"
                >
                  Cambia foto
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 px-6 py-10 text-center"
              >
                {processing ? (
                  <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
                ) : (
                  <UploadCloud className="h-8 w-8 text-amber-300" />
                )}
                <div className="text-sm font-extrabold text-white">
                  {processing
                    ? 'Ottimizzazione 600×450 in corso...'
                    : 'Clicca o trascina una foto qui'}
                </div>
                <p className="text-xs text-slate-400">
                  Ritaglio 4:3 (volti in alto), compressione JPEG 600×450 e stile cartoon opzionale.
                </p>
              </button>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          {processed && (
            <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 ring-1 ring-emerald-500/30">
              <span>
                Pronta ({cartoonize ? 'Cartoon' : 'Originale'}): {processed.width}×{processed.height} JPEG
              </span>
              <strong>{formatBytes(processed.sizeBytes)}</strong>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold tracking-wider text-slate-300 uppercase">
              Nome giocatore (opzionale)
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder='Es. "Fanto" o "Giò #14"'
              maxLength={40}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Appare in basso a sinistra sulla carta giocata (es. &ldquo;Difendo con Fanto!&rdquo;).
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={!processed || processing}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
            >
              Aggiungi alla carta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
