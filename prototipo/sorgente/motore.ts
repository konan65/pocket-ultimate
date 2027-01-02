// Punto d'ingresso del pacchetto "motore": riusa il codice vero del gioco (regole, bot, testi, disegno delle carte)
// senza toccarlo. Il prototipo lo impacchetta dentro l'HTML come window.PU.
import {
  applyAction, createInitialGameState, fromRelZone, getActingPlayer, getTargetRelZone,
  isDefenseCardPlayable, isOffenseCardPlayable, sanitizeStateForPlayer, toRelZone,
} from '../../src/engine/engine';
import { chooseBotAction } from '../../src/engine/bot';
import { OFFENSE_CARDS, getCardName, isSapuc } from '../../src/engine/cards';
import {
  describeCard, describeDefenseShort, describeOffenseShort, describePlay, describeThrow,
  getCardLabel, getPlayAction, withTeamNames,
} from '../../src/components/gameText';
import { describeMoment } from '../../src/components/tableMoment';
import { rollHint, waitingRollKind } from '../../src/components/rollHint';
import { getLang, pick, setLang, tr } from '../../src/i18n';
import { drawCard, isCardArtReady, loadTeamCardArt } from '../../src/art/cardArt';
import { getCast } from '../../src/art/casts';
import { toKit } from '../../src/art/paint';

/** Come PaintedCard: disegna la carta nella forma esatta del suo riquadro. */
function paint(canvas: HTMLCanvasElement, cardId: any, team: any): void {
  const cast = getCast(team.id);
  const kit = toKit(team);
  const go = () => {
    const g = canvas.getContext('2d');
    const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 1));
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!g || !w || !h) return;
    canvas.width = w; canvas.height = h;
    drawCard(g, w, h, cardId, kit, cast);
  };
  if (isCardArtReady(cast)) go();
  else loadTeamCardArt(cast).then(go, () => {});
}

(window as any).PU = {
  applyAction, createInitialGameState, fromRelZone, getActingPlayer, getTargetRelZone,
  isDefenseCardPlayable, isOffenseCardPlayable, sanitizeStateForPlayer, toRelZone, chooseBotAction,
  OFFENSE_CARDS, getCardName, isSapuc, describeCard, describeDefenseShort, describeOffenseShort, describePlay,
  describeThrow, getCardLabel, getPlayAction, withTeamNames, describeMoment, rollHint, waitingRollKind, getLang, pick, setLang, tr,
  paint, toKit,
};
