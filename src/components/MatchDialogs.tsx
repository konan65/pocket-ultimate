import React from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog } from './Dialog';

const PRIMARY = 'h-12 flex-1 rounded-xl bg-amber-400 font-extrabold text-slate-950';
const SECONDARY = 'h-12 flex-1 rounded-xl border border-slate-600 bg-slate-800 font-bold';

export const LeaveDialog: React.FC<{ onLeave: () => void; onStay: () => void }> = ({
  onLeave,
  onStay,
}) => (
  <Dialog title="Vuoi uscire?" onDismiss={onStay}>
    <p className="mt-2 text-sm">La partita in corso andrà persa.</p>
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onLeave} className={SECONDARY}>
        Esci
      </button>
      <button type="button" onClick={onStay} className={PRIMARY}>
        Resta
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
  <Dialog title="Connessione persa">
    <p className="mt-2 text-sm">
      {isGuest
        ? (error ?? 'Mi ricollego alla stanza...')
        : `Tieni aperta questa pagina: il tuo avversario può rientrare nella stessa partita con il codice ${roomCode}.`}
    </p>
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={onLeave} className={SECONDARY}>
        Esci
      </button>
      {isGuest && !connecting ? (
        <button type="button" onClick={onReconnect} className={PRIMARY}>
          Riconnetti
        </button>
      ) : (
        <div className="flex h-12 flex-1 items-center justify-center gap-2 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          In attesa
        </div>
      )}
    </div>
  </Dialog>
);
