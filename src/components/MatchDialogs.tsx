import React, { useEffect, useState } from 'react';
import { tr } from '../i18n';
import { Loader2 } from 'lucide-react';
import { getInviteLinks, getInviteUrl } from '../network/invite';
import { Dialog } from './Dialog';

const PRIMARY = 'h-12 flex-1 rounded-xl bg-amber-400 font-extrabold text-slate-950';
const SECONDARY = 'h-12 flex-1 rounded-xl border border-slate-600 bg-slate-800 font-bold';

export const LeaveDialog: React.FC<{ onLeave: () => void; onStay: () => void }> = ({
  onLeave,
  onStay,
}) => (
  <Dialog title={tr('Vuoi uscire?', 'Leave the match?')} onDismiss={onStay}>
    <p className="mt-2 text-sm">{tr('La partita in corso andrà persa.', 'The current match will be lost.')}</p>
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onLeave} className={SECONDARY}>
        {tr('Esci', 'Leave')}
      </button>
      <button type="button" onClick={onStay} className={PRIMARY}>
        {tr('Resta', 'Stay')}
      </button>
    </div>
  </Dialog>
);

interface ConnectionLostDialogProps {
  isGuest: boolean;
  /** The other player left on purpose */
  opponentLeft: boolean;
  /** This page is no longer the one playing: why */
  replaced: string | null;
  roomCode: string | null;
  onReconnect: () => void;
  onLeave: () => void;
  /** Nothing left to lose: leave without asking */
  onClose: () => void;
}

/** Short interruptions heal by themselves: don't cover the table for those. */
const SHOW_AFTER_MS = 1200;

export const ConnectionLostDialog: React.FC<ConnectionLostDialogProps> = ({
  isGuest,
  opponentLeft,
  replaced,
  roomCode,
  onReconnect,
  onLeave,
  onClose,
}) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible && !opponentLeft && !replaced) return null;

  const over = replaced !== null || (opponentLeft && isGuest);
  const links =
    !isGuest && roomCode
      ? getInviteLinks(
          tr('Rientra nella nostra partita di Pocket Ultimate:', 'Come back to our Pocket Ultimate match:'),
          getInviteUrl(roomCode),
        )
      : null;

  return (
    <Dialog
      title={
        opponentLeft
          ? tr('L’avversario è uscito', 'Your opponent left')
          : replaced
            ? tr('Partita aperta altrove', 'Match open elsewhere')
            : tr('Connessione persa', 'Connection lost')
      }
    >
      {!over && (
        <p className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-slate-950/70 p-3 text-sm font-bold text-amber-300">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          {isGuest
            ? tr('Ti ricollego da solo...', 'Getting you back in...')
            : tr('Aspetto che rientri...', 'Waiting for them to come back...')}
        </p>
      )}
      <p className="mt-3 text-sm">
        {replaced ??
          (over
            ? tr('Chi ha creato la stanza ha chiuso la partita.', 'The match was closed by its owner.')
            : isGuest
              ? tr(
                  'La partita è salva e riprende da dove eravate. Tieni aperta questa pagina.',
                  'The match is safe and goes on from where you were. Keep this page open.',
                )
              : opponentLeft
                ? tr(
                    'La partita resta salva: se ci ripensa, può rientrare dal link.',
                    'The match stays saved: they can still come back with the link.',
                  )
                : tr(
                  'La partita è salva. Se il tuo avversario ha chiuso la pagina, rimandagli il link:',
                  'The match is safe. If your opponent closed the page, send them the link again:',
                ))}
      </p>
      {links && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a
            href={links.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 items-center justify-center rounded-xl bg-[#25d366] text-sm font-extrabold text-slate-950"
          >
            WhatsApp
          </a>
          <a
            href={links.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 items-center justify-center rounded-xl bg-[#2aabee] text-sm font-extrabold text-slate-950"
          >
            Telegram
          </a>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={over ? onClose : onLeave} className={SECONDARY}>
          {tr('Esci', 'Leave')}
        </button>
        {isGuest && !over && (
          <button type="button" onClick={onReconnect} className={PRIMARY}>
            {tr('Riprova ora', 'Try now')}
          </button>
        )}
      </div>
    </Dialog>
  );
};
