import React from 'react';
import { tr } from '../i18n';
import { Loader2 } from 'lucide-react';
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
  connecting: boolean;
  error: string | null;
  roomCode: string | null;
  onReconnect: () => void;
  onLeave: () => void;
}

export const ConnectionLostDialog: React.FC<ConnectionLostDialogProps> = ({
  isGuest,
  connecting,
  error,
  roomCode,
  onReconnect,
  onLeave,
}) => (
  <Dialog title={tr('Connessione persa', 'Connection lost')}>
    <p className="mt-2 text-sm">
      {isGuest
        ? (error ?? tr('Mi ricollego alla stanza...', 'Reconnecting to the room...'))
        : tr(
            `Tieni aperta questa pagina: il tuo avversario può rientrare nella stessa partita con il codice ${roomCode}.`,
            `Keep this page open: your opponent can rejoin the same match with code ${roomCode}.`,
          )}
    </p>
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onLeave} className={SECONDARY}>
        {tr('Esci', 'Leave')}
      </button>
      {isGuest && !connecting ? (
        <button type="button" onClick={onReconnect} className={PRIMARY}>
          {tr('Riconnetti', 'Reconnect')}
        </button>
      ) : (
        <div className="flex h-12 flex-1 items-center justify-center gap-2 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          {tr('In attesa', 'Waiting')}
        </div>
      )}
    </div>
  </Dialog>
);
