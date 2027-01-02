import React, { useState } from 'react';
import {
  ArrowLeft,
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
import { SCORE_LIMIT } from '../network/series';
import { DEFAULT_TEAM_P2, useTeams } from '../teams';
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
}

const formatText = (config: LobbyConfig) =>
  config.bestOf === 3
    ? tr(`Al meglio delle 3: 3 partite da ${SCORE_LIMIT} punti.`, `Best of 3: 3 matches of ${SCORE_LIMIT} points.`)
    : tr(`Si vince a ${config.scoreLimit} punti.`, `First to ${config.scoreLimit} points.`);

/** From the invite to the first throw: the host sends the link, the guest picks a team. */
export const OnlineRoom: React.FC<OnlineRoomProps> = (props) => (
  <div className="mx-auto min-h-dvh w-full max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8">
    <div className="mb-2 flex min-h-[3.25rem] items-center gap-2.5">
      <button
        type="button"
        onClick={props.onLeave}
        aria-label={tr('Esci dalla stanza e torna al menu', 'Leave the room and go back to the menu')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-pu-ink shadow-pu transition active:scale-95"
      >
        <ArrowLeft className="h-[22px] w-[22px]" strokeWidth={2.6} />
      </button>
      <span className="text-2xl leading-tight font-black tracking-tight">
        {props.role === 'host' ? tr('La tua stanza', 'Your room') : tr('Stanza online', 'Online room')}
      </span>
    </div>
    {props.role === 'host' ? <HostRoom {...props} /> : <GuestRoom {...props} />}
  </div>
);

const ErrorBox: React.FC<{ text: string | null }> = ({ text }) => (
  <p role="alert" className="rounded-2xl bg-rose-100 p-3.5 text-sm font-extrabold text-rose-800">
    {text}
  </p>
);

const HostRoom: React.FC<OnlineRoomProps> = ({
  roomCode,
  config,
  connStatus,
  error,
  guestArrived,
  onChangeHostTeam,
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
      <div className="pt-2">
        <ErrorBox text={error} />
      </div>
    );
  }

  return (
    <div className="pt-2 text-center">
      <h1 className="text-xl font-black">{tr('La tua stanza è pronta!', 'Your room is ready!')}</h1>
      <p className="mt-1 text-sm font-semibold text-pu-mut">
        {tr('L’hai creata tu: ora manda il link all’avversario.', 'You created it: now send your opponent the link.')} {formatText(config)}
      </p>
      <div className="mt-3 text-left">
        <TeamSelect
          light
          label={tr('La tua squadra (puoi ancora cambiarla)', 'Your team (you can still change it)')}
          selectedId={config.teamIds[0]}
          onChange={onChangeHostTeam}
        />
      </div>

      <div
        aria-live="polite"
        className={`mt-4 flex items-center justify-center gap-2.5 rounded-2xl p-3.5 text-sm font-extrabold ${
          guestArrived ? 'bg-emerald-100 text-emerald-900' : 'bg-pu-purt text-pu-pur'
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
          className="inline-flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-[#25d366] text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#179a4a] transition active:translate-y-0.5 min-[360px]:gap-2 min-[360px]:text-base"
        >
          <MessageCircle className="h-5 w-5" />
          WhatsApp
        </a>
        <a
          href={links.telegram}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-[#2aabee] text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#1a82b8] transition active:translate-y-0.5 min-[360px]:gap-2 min-[360px]:text-base"
        >
          <Send className="h-5 w-5" />
          Telegram
        </a>
        <button
          type="button"
          onClick={copyInvite}
          className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-pu-ink shadow-pu ${canShare ? '' : 'col-span-2'}`}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? tr('Copiato!', 'Copied!') : tr('Copia link', 'Copy link')}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={shareInvite}
            className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-pu-ink shadow-pu"
          >
            <Share2 className="h-4 w-4" />
            {tr('Altre app', 'Other apps')}
          </button>
        )}
      </div>

      <p className="mt-4 text-sm font-semibold text-pu-ink">
        {tr(
          'Dopo l’invio torna su questa pagina: la partita parte da sola appena l’avversario ha scelto la squadra.',
          'Then come back to this page: the match starts by itself as soon as your opponent has picked a team.',
        )}
      </p>
      <p className="mt-2 text-xs font-bold text-pu-mut">
        {tr('Codice della stanza:', 'Room code:')} <strong className="rounded-lg bg-pu-tint px-2 py-0.5 text-pu-ink">{roomCode}</strong>
      </p>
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
      <div className="pt-2">
        <ErrorBox text={error} />
      </div>
    );
  }

  if (canRejoin) {
    return (
      <div className="pt-2 text-center">
        <h1 className="text-xl font-black">
          {tr('La partita è ancora in corso!', 'The match is still on!')}
        </h1>
        <p className="mt-1 text-sm font-semibold text-pu-mut">
          {tr(
            `Riprendi da dove eravate, contro ${hostTeam.name}.`,
            `Pick up where you left off, against ${hostTeam.name}.`,
          )}
        </p>
        <button
          type="button"
          onClick={() => onConfirmTeam(config.teamIds[1])}
          className="pu-btn mt-4 h-14 w-full rounded-2xl text-lg font-black"
        >
          {tr('Rientra nella partita', 'Rejoin the match')}
        </button>
      </div>
    );
  }

  return (
    <div className="pt-2">
      <div className="text-center">
        {hostKnown ? (
          <>
            <div className="flex justify-center">
              <TeamAvatar team={hostTeam} />
            </div>
            <h1 className="mt-2 text-xl font-black">
              {tr(`${hostTeam.name} ti sfida!`, `${hostTeam.name} challenges you!`)}
            </h1>
            <p className="mt-1 text-sm font-semibold text-pu-mut">{formatText(config)}</p>
          </>
        ) : (
          <h1 className="text-xl font-black">
            {tr('Sei stato sfidato!', 'You’ve been challenged!')}
          </h1>
        )}
      </div>

      <div className="mt-4">
        <TeamSelect
          light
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
        <p role="alert" className="mt-2 rounded-2xl bg-rose-100 p-2.5 text-center text-sm font-extrabold text-rose-800">
          {tr(
            `${hostTeam.name} l’ha già presa il tuo avversario: scegline un’altra.`,
            `Your opponent already has ${hostTeam.name}: pick another team.`,
          )}
        </p>
      )}

      {guestReady && !isTaken ? (
        <div className="mt-4 flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-emerald-100 p-3 text-center text-base font-extrabold text-emerald-900">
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
          className="pu-btn mt-4 h-14 w-full rounded-2xl text-lg font-black"
        >
          {tr('Gioca', 'Play')}
        </button>
      )}

      {!connected && (
        <p aria-live="polite" className="mt-3 text-center text-sm font-semibold text-pu-mut">
          {failedOnce
            ? tr(
                `Chi ti ha invitato non è sulla pagina del gioco (stanza ${roomCode}). Tieni aperta questa pagina: appena torna, la partita parte da sola. Se la stanza l’hai creata tu, riaprila dal browser in cui l’hai creata.`,
                `Whoever invited you isn’t on the game page (room ${roomCode}). Keep this page open: the match starts by itself as soon as they’re back. If you created this room, open it in the browser you created it with.`,
              )
            : tr('Mi collego alla stanza...', 'Connecting to the room...')}
        </p>
      )}
    </div>
  );
};
