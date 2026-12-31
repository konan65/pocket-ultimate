import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Send,
  Share2,
} from 'lucide-react';
import { tr } from '../i18n';
import { getInviteLinks, getInviteUrl } from '../network/invite';
import type { ConnectionStatus, LobbyConfig } from '../network/types';
import { DEFAULT_TEAM_P2, useTeams } from '../teams';
import { LanguageSwitch } from './LanguageSwitch';
import { TeamAvatar, TeamSelect } from './TeamSelect';

interface OnlineRoomProps {
  role: 'host' | 'guest';
  roomCode: string;
  config: LobbyConfig;
  connStatus: ConnectionStatus;
  error: string | null;
  guestArrived: boolean;
  guestReady: boolean;
  hostKnown: boolean;
  blocked: boolean;
  /** The match is already on: only the seat has to be taken back */
  canRejoin: boolean;
  onConfirmTeam: (teamId: string) => void;
  onChangeHostTeam: (teamId: string) => void;
  onLeave: () => void;
  onOpenRules: () => void;
}

/** From the invite to the first throw: the host sends the link, the guest picks a team. */
export const OnlineRoom: React.FC<OnlineRoomProps> = (props) => (
  <div className="px-3 py-4 sm:px-4 sm:py-10">
    <div className="mx-auto max-w-md rounded-3xl border border-emerald-500/25 bg-slate-900/90 p-4 shadow-2xl sm:p-6">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <span className="text-base font-black text-white">Pocket Ultimate</span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            onClick={props.onOpenRules}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200"
          >
            <BookOpen className="h-4 w-4" />
            {tr('Regole', 'Rules')}
          </button>
          <LanguageSwitch />
        </span>
      </div>
      {props.role === 'host' ? <HostRoom {...props} /> : <GuestRoom {...props} />}
    </div>
  </div>
);

const LeaveButton: React.FC<{ onLeave: () => void }> = ({ onLeave }) => (
  <button
    type="button"
    onClick={onLeave}
    className="mt-3 h-11 w-full rounded-xl text-sm font-bold text-slate-300 hover:text-white"
  >
    {tr('Annulla e torna al menu', 'Cancel and go back to the menu')}
  </button>
);

const HostRoom: React.FC<OnlineRoomProps> = ({
  roomCode,
  config,
  connStatus,
  error,
  guestArrived,
  onChangeHostTeam,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const inviteUrl = getInviteUrl(roomCode);
  const message = tr(
    'Ti sfido a Pocket Ultimate! Apri il link, scegli la squadra e giochiamo:',
    'I challenge you to Pocket Ultimate! Open the link, pick your team and let’s play:',
  );
  const links = getInviteLinks(message, inviteUrl);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the other buttons still work
    }
  };

  // The system sheet of phones, for every other app
  const canShare = typeof navigator.share === 'function';
  const shareInvite = async () => {
    try {
      await navigator.share({ title: 'Pocket Ultimate', text: message, url: inviteUrl });
    } catch {
      // Share sheet closed by the user
    }
  };

  if (connStatus === 'error') {
    return (
      <div className="pt-4 text-center">
        <p role="alert" className="rounded-xl bg-rose-500/15 p-3 text-sm font-semibold text-rose-200">
          {error}
        </p>
        <LeaveButton onLeave={onLeave} />
      </div>
    );
  }

  return (
    <div className="pt-4 text-center">
      <h1 className="text-xl font-black text-white">{tr('La tua stanza è pronta!', 'Your room is ready!')}</h1>
      <p className="mt-1 text-sm text-slate-300">
        {tr(
          `L’hai creata tu: ora manda il link all’avversario. Si vince a ${config.scoreLimit}.`,
          `You created it: now send your opponent the link. First to ${config.scoreLimit}.`,
        )}
      </p>
      <div className="mt-3 text-left">
        <TeamSelect
          label={tr('La tua squadra (puoi ancora cambiarla)', 'Your team (you can still change it)')}
          selectedId={config.teamIds[0]}
          onChange={onChangeHostTeam}
        />
      </div>

      <div
        aria-live="polite"
        className={`mt-4 flex items-center justify-center gap-2.5 rounded-xl p-3 text-sm font-extrabold ${
          guestArrived ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950/70 text-amber-300'
        }`}
      >
        {guestArrived ? (
          <CheckCircle2 className="h-5 w-5 shrink-0" />
        ) : (
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
        )}
        {guestArrived
          ? tr('È arrivato! Sta scegliendo la squadra...', 'They’re here, picking a team...')
          : tr('Aspetto il tuo avversario...', 'Waiting for your opponent...')}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <a
          href={links.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-14 items-center justify-center gap-1.5 rounded-xl bg-[#25d366] text-sm font-extrabold text-slate-950 transition hover:brightness-110 min-[360px]:gap-2 min-[360px]:text-base"
        >
          <MessageCircle className="h-5 w-5" />
          WhatsApp
        </a>
        <a
          href={links.telegram}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-14 items-center justify-center gap-1.5 rounded-xl bg-[#2aabee] text-sm font-extrabold text-slate-950 transition hover:brightness-110 min-[360px]:gap-2 min-[360px]:text-base"
        >
          <Send className="h-5 w-5" />
          Telegram
        </a>
        <button
          type="button"
          onClick={copyInvite}
          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 text-sm font-bold text-slate-100 hover:border-slate-400 ${canShare ? '' : 'col-span-2'}`}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? tr('Copiato!', 'Copied!') : tr('Copia link', 'Copy link')}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={shareInvite}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 text-sm font-bold text-slate-100 hover:border-slate-400"
          >
            <Share2 className="h-4 w-4" />
            {tr('Altre app', 'Other apps')}
          </button>
        )}
      </div>

      <p className="mt-4 text-sm text-slate-200">
        {tr(
          'Dopo l’invio torna su questa pagina: la partita parte da sola appena l’avversario ha scelto la squadra.',
          'Then come back to this page: the match starts by itself as soon as your opponent has picked a team.',
        )}
      </p>
      <p className="mt-2 text-xs text-slate-400">
        {tr('Codice della stanza:', 'Room code:')} <strong className="text-slate-200">{roomCode}</strong>
      </p>
      <LeaveButton onLeave={onLeave} />
    </div>
  );
};

const GuestRoom: React.FC<OnlineRoomProps> = ({
  roomCode,
  config,
  connStatus,
  error,
  guestReady,
  hostKnown,
  blocked,
  canRejoin,
  onConfirmTeam,
  onLeave,
}) => {
  const { teams, getTeamById } = useTeams();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [failedOnce, setFailedOnce] = useState(false);
  const hostTeam = getTeamById(config.teamIds[0]);
  const connected = connStatus === 'connected';
  const takenId = hostKnown ? hostTeam.id : null;
  // Until they choose, guests get a team that is free
  const teamId =
    chosenId ??
    (takenId === DEFAULT_TEAM_P2.id
      ? (teams.find((t) => t.id !== takenId) ?? DEFAULT_TEAM_P2)
      : DEFAULT_TEAM_P2
    ).id;
  const isTaken = teamId === takenId;

  // Retries go on in the background: don't flash between "connecting" and "not there"
  const failed = connStatus === 'error' || connStatus === 'disconnected';
  if (failed && !failedOnce) setFailedOnce(true);
  if (connected && failedOnce) setFailedOnce(false);

  if (blocked) {
    return (
      <div className="pt-4 text-center">
        <p role="alert" className="rounded-xl bg-rose-500/15 p-3 text-sm font-semibold text-rose-200">
          {error}
        </p>
        <LeaveButton onLeave={onLeave} />
      </div>
    );
  }

  if (canRejoin) {
    return (
      <div className="pt-4 text-center">
        <h1 className="text-xl font-black text-white">
          {tr('La partita è ancora in corso!', 'The match is still on!')}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {tr(
            `Riprendi da dove eravate, contro ${hostTeam.name}.`,
            `Pick up where you left off, against ${hostTeam.name}.`,
          )}
        </p>
        <button
          type="button"
          onClick={() => onConfirmTeam(config.teamIds[1])}
          className="mt-4 h-14 w-full rounded-xl bg-amber-400 text-lg font-black text-slate-950 hover:bg-amber-300"
        >
          {tr('Rientra nella partita', 'Rejoin the match')}
        </button>
        <LeaveButton onLeave={onLeave} />
      </div>
    );
  }

  return (
    <div className="pt-4">
      <div className="text-center">
        {hostKnown ? (
          <>
            <div className="flex justify-center">
              <TeamAvatar team={hostTeam} />
            </div>
            <h1 className="mt-2 text-xl font-black text-white">
              {tr(`${hostTeam.name} ti sfida!`, `${hostTeam.name} challenges you!`)}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              {tr(`Si vince a ${config.scoreLimit} punti.`, `First to ${config.scoreLimit} points.`)}
            </p>
          </>
        ) : (
          <h1 className="text-xl font-black text-white">
            {tr('Sei stato sfidato!', 'You’ve been challenged!')}
          </h1>
        )}
      </div>

      <div className="mt-4">
        <TeamSelect
          label={tr('Scegli la tua squadra', 'Pick your team')}
          selectedId={teamId}
          takenId={takenId}
          onChange={(id) => {
            setChosenId(id);
            if (guestReady) onConfirmTeam(id);
          }}
        />
      </div>

      {isTaken && (
        <p role="alert" className="mt-2 rounded-xl bg-rose-500/15 p-2.5 text-center text-sm font-semibold text-rose-200">
          {tr(
            `${hostTeam.name} l’ha già presa il tuo avversario: scegline un’altra.`,
            `Your opponent already has ${hostTeam.name}: pick another team.`,
          )}
        </p>
      )}

      {guestReady && !isTaken ? (
        <div className="mt-4 flex min-h-14 items-center justify-center gap-2.5 rounded-xl bg-emerald-400 p-3 text-center text-base font-extrabold text-slate-950">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
          {connected ? tr('Si parte...', 'Here we go...') : tr('Pronto! Manca solo l’avversario', 'Ready! Just waiting for your opponent')}
        </div>
      ) : (
        <button
          type="button"
          disabled={isTaken}
          onClick={() => {
            setChosenId(teamId);
            onConfirmTeam(teamId);
          }}
          className="mt-4 h-14 w-full disabled:opacity-40 rounded-xl bg-amber-400 text-lg font-black text-slate-950 hover:bg-amber-300"
        >
          {tr('Gioca', 'Play')}
        </button>
      )}

      {!connected && (
        <p aria-live="polite" className="mt-3 text-center text-sm text-slate-300">
          {failedOnce
            ? tr(
                `Chi ti ha invitato non è sulla pagina del gioco (stanza ${roomCode}). Tieni aperta questa pagina: appena torna, la partita parte da sola. Se la stanza l’hai creata tu, riaprila dal browser in cui l’hai creata.`,
                `Whoever invited you isn’t on the game page (room ${roomCode}). Keep this page open: the match starts by itself as soon as they’re back. If you created this room, open it in the browser you created it with.`,
              )
            : tr('Mi collego alla stanza...', 'Connecting to the room...')}
        </p>
      )}
      <LeaveButton onLeave={onLeave} />
    </div>
  );
};
