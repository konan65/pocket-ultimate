import React, { useEffect } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Shield, Swords } from 'lucide-react';
import type { TeamPair } from '../components/gameText';
import { getActingPlayer } from '../engine/engine';
import type { FlipCall, PlayerAction, PlayerIndex, PublicPlayerView } from '../engine/types';
import { tr } from '../i18n';
import type { TeamConfig } from '../teams';
import { prefersReducedMotion } from '../useMediaQuery';
import { soundEffects } from '../utils/sound';
import { FLIP_MS } from './timing';
import type { FlipStage } from './useFlipStage';
import './flip.css';

interface DiscFlipProps {
  stage: FlipStage;
  view: PublicPlayerView;
  teams: TeamPair;
  /** Two players on this screen: whoever's turn it is can touch it */
  hotseat: boolean;
  /** On the upright table my cards stay in sight below, to choose how to start */
  overTable: boolean;
  blocked: boolean;
  onAction: (action: PlayerAction) => void;
}

/** Like in a real match: two discs in the air, one captain calls "same" or "different". */
export const DiscFlip: React.FC<DiscFlipProps> = ({ stage, view, teams, hotseat, overTable, blocked, onAction }) => {
  const flip = view.flip!;
  const me = view.myIndex;
  const mine = (player: PlayerIndex) => hotseat || player === me;
  const acting = getActingPlayer(view);
  const canAct = !blocked && acting !== null && mine(acting);
  const callText = (call: FlipCall) => (call === 'same' ? tr('Uguali', 'Same') : tr('Diversi', 'Different'));
  const same = flip.up !== null && flip.up[0] === flip.up[1];

  useEffect(() => {
    if (stage === 'air') {
      soundEffects.pullFlight(FLIP_MS - 500);
      const timer = window.setTimeout(() => soundEffects.cardPlay(), FLIP_MS - 350);
      return () => window.clearTimeout(timer);
    }
    if (stage === 'landed') soundEffects.success();
  }, [stage]);

  let title: string;
  let detail: string;
  if (stage === 'call') {
    title = tr('Chi comincia?', 'Who starts?');
    detail = canAct
      ? hotseat
        ? tr(`${teams[flip.caller].name}, come cadranno i due dischi?`, `${teams[flip.caller].name}, how will the two discs land?`)
        : tr('Come cadranno i due dischi? Se indovini, scegli tu.', 'How will the two discs land? Guess right and you choose.')
      : tr(`${teams[flip.caller].name} sta chiamando i dischi…`, `${teams[flip.caller].name} is making the call…`);
  } else if (stage === 'air') {
    title = `${callText(flip.call!)}!`;
    detail = tr(`Ha chiamato ${teams[flip.caller].name}`, `Called by ${teams[flip.caller].name}`);
  } else if (stage === 'landed') {
    title = same ? tr('Uguali!', 'Same!') : tr('Diversi!', 'Different!');
    detail = !hotseat && flip.winner !== me && flip.caller === me
      ? tr(`Avevi chiamato «${callText(flip.call!)}»: sceglie ${teams[flip.winner!].name}`, `You called “${callText(flip.call!)}”: ${teams[flip.winner!].name} chooses`)
      : hotseat || flip.winner !== me
      ? tr(`${teams[flip.winner!].name} vince e sceglie come cominciare`, `${teams[flip.winner!].name} wins and chooses how to start`)
      : tr('Hai vinto! Come vuoi cominciare?', 'You won! How do you want to start?');
  } else {
    const attacker = teams[view.attacker].name;
    title = hotseat
      ? tr(`Attacca ${attacker}`, `${attacker} attacks`)
      : view.attacker === me
        ? tr('Attacchi tu!', 'You’re on offense!')
        : tr('Difendi tu!', 'You’re on defense!');
    detail = tr(`Il primo pull è di ${teams[view.defender].name}`, `${teams[view.defender].name} throws the first pull`);
  }

  return (
    <section
      aria-label={tr('Lancio dei dischi', 'Disc flip')}
      data-flip={stage}
      className={`disc-flip ${overTable && !hotseat ? 'disc-flip-over-cards' : ''}`}
    >
      <div aria-live="polite" className="text-center">
        <h2 className="text-[clamp(1.7rem,calc(34*var(--u)),3.4rem)] leading-none font-black">{title}</h2>
        <p className="mt-2 text-[clamp(0.95rem,calc(16*var(--u)),1.4rem)] leading-tight font-extrabold text-[#e6dcff]">{detail}</p>
      </div>

      <div className="disc-flip-sky">
        {([0, 1] as const).map((player) => (
          <FlippingDisc key={player} team={teams[player]} stage={stage} up={flip.up?.[player] ?? true} second={player === 1} />
        ))}
      </div>

      <div className="flex min-h-[clamp(4rem,calc(76*var(--u)),7rem)] w-full max-w-md items-stretch justify-center gap-3">
        {stage === 'call' && canAct && (['same', 'different'] as const).map((call) => (
          <button key={call} type="button" className="disc-flip-button" onClick={() => onAction({ type: 'CALL_FLIP', player: flip.caller, call })}>
            {callText(call)}
          </button>
        ))}
        {stage === 'landed' && canAct && (
          <>
            <button type="button" className="disc-flip-button" onClick={() => onAction({ type: 'CHOOSE_START', player: flip.winner!, choice: 'attack' })}>
              <span className="flex items-center justify-center gap-1.5"><Swords className="h-[1em] w-[1em]" />{tr('Attacco', 'Offense')}</span>
              <small>{tr('Ricevi il disco', 'You receive the disc')}</small>
            </button>
            <button type="button" className="disc-flip-button" onClick={() => onAction({ type: 'CHOOSE_START', player: flip.winner!, choice: 'defend' })}>
              <span className="flex items-center justify-center gap-1.5"><Shield className="h-[1em] w-[1em]" />{tr('Difesa', 'Defense')}</span>
              <small>{tr('Lanci il pull', 'You throw the pull')}</small>
            </button>
          </>
        )}
      </div>
    </section>
  );
};

const AIR = (FLIP_MS - 350) / 1000;

const FlippingDisc: React.FC<{ team: TeamConfig; stage: FlipStage; up: boolean; second: boolean }> = ({ team, stage, up, second }) => {
  const calm = prefersReducedMotion();
  const flying = stage === 'air';
  const landed = stage === 'landed' || stage === 'chosen';
  // Always more than three turns, ending on the right side; the two discs spin differently
  const end = (second ? -1 : 1) * (360 * (second ? 4 : 3) + (up ? 0 : 180));
  const rest = up ? 0 : 180;
  return (
    <div className="flex flex-col items-center">
      <MotionConfig reducedMotion="never">
        <div className="disc-flip-stage">
          <motion.div
            key={flying ? 'air' : landed ? 'landed' : 'ready'}
            className="disc-flip-body"
            initial={flying ? { y: 0, rotateX: 0, rotateZ: 0, scale: 1, opacity: 1 } : false}
            animate={
              flying
                ? calm
                  ? // Without the spin: it fades out and comes back as it landed
                    { opacity: [1, 0, 0, 1], rotateX: [0, 0, rest, rest] }
                  : { y: ['0%', '-52%', '0%', '-7%', '0%'], rotateX: [0, end * 0.55, end, end, end], rotateZ: [0, second ? -14 : 14, 0, 0, 0], scale: [1, 1.18, 1, 1, 1] }
                : { rotateX: landed ? rest : 0, y: 0, rotateZ: 0, scale: 1, opacity: 1 }
            }
            transition={
              flying
                ? calm
                  ? { duration: AIR, times: [0, 0.3, 0.7, 1] }
                  : { duration: AIR + (second ? 0.16 : 0), times: [0, 0.42, 0.84, 0.92, 1], ease: ['easeOut', 'easeIn', 'easeOut', 'easeIn'] }
                : { duration: 0 }
            }
          >
            <span className="disc-flip-side" style={{ borderColor: team.colors.primary }}>
              <span style={{ backgroundColor: `${team.colors.primary}26`, color: team.colors.primary }}>{team.shortName.slice(0, 5)}</span>
            </span>
            <span className="disc-flip-side disc-flip-under" style={{ borderColor: team.colors.primary }}>
              <span />
            </span>
          </motion.div>
        </div>
      </MotionConfig>
      <span aria-hidden={!landed} className={`mt-3 rounded-full bg-white/15 px-3 py-1 text-[clamp(0.8rem,calc(13*var(--u)),1.1rem)] font-extrabold transition-opacity ${landed ? '' : 'opacity-0'}`}>
        {up ? tr('A faccia in su', 'Right side up') : tr('A faccia in giù', 'Upside down')}
      </span>
    </div>
  );
};
