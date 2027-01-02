import React from 'react';

const H: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-base font-extrabold text-amber-300">{children}</h3>
);

/** English version of the rules: keep it in step with RulesIt. */
export const RulesEn: React.FC = () => (
  <>
    <section className="space-y-2">
      <H>1. Components & separate decks</H>
      <p>
        <strong>Pocket Ultimate</strong> uses two decks that are always kept apart:
        <strong> 32 offense cards</strong> (red) and <strong>31 defense cards</strong> (blue), a
        six-sided die, a two-sided disc and a field divided into 4 zones (two end zones and two
        halves). At the start each player gets <strong>5 offense cards</strong> and{' '}
        <strong>5 defense cards</strong>.
      </p>
    </section>

    <section className="space-y-2">
      <H>2. The pull (start of every point)</H>
      <p>
        <strong>Who starts?</strong> Before the match two discs are flipped in the air and one player
        calls <strong>same</strong> or <strong>different</strong>. A right call means they choose to
        attack or defend, otherwise their opponent does. Then the defense rolls for the pull:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-slate-300">
        <li><strong>Roll 1:</strong> the offense starts in the opponent’s half (one step from the goal!).</li>
        <li><strong>Roll 2:</strong> the offense starts in its own half.</li>
        <li><strong>Roll 3, 4 or 5:</strong> the offense starts in its own end zone.</li>
        <li>
          <strong>Roll 6 (perfect pull):</strong> the defense chooses between:
          <ul className="mt-1 list-[circle] space-y-0.5 pl-5">
            <li><strong>Trap:</strong> the offense starts in its own end zone but <em>trapped</em> (Sideline Trap): it can only play a Break card.</li>
            <li><strong>Catch test:</strong> the offense rolls: on a <strong>1 or 2</strong> it drops the pull (the defense gets the disc, one step from the goal), on a <strong>3–6</strong> it starts in the middle of its own end zone.</li>
          </ul>
        </li>
      </ul>
    </section>

    <section className="space-y-2">
      <H>3. Playing and completing passes</H>
      <p>
        The offense plays an offense card and the defense answers with a defense card. Every throw
        has a <strong>number to roll</strong>: Blade, for example, succeeds on{' '}
        <strong>3 or more</strong>. <strong>Safe</strong> throws succeed without a roll.
      </p>
      <p>
        A defense that works against that throw <strong>raises the number</strong>: Blade D is +2,
        so Blade now needs <strong>5 or more</strong> (3 + 2). Even a safe throw must be rolled
        against the right defense: Backhand against Backhand D (+3) succeeds on{' '}
        <strong>3 or more</strong>. If the defense doesn’t work against that throw, the number stays
        the same.
      </p>
      <p>
        When a throw fails: on a <strong>1 (Handblock)</strong> the turnover happens in the
        thrower’s zone (if that was their own end zone, it moves to the half in front of it, keeping
        any Trap); on a <strong>2 or more</strong> it happens in the zone where the disc would have
        landed.
      </p>
    </section>

    <section className="space-y-2">
      <H>4. Drawing cards</H>
      <p>
        During a point, whenever a hand goes down to <strong>2 cards</strong>, that player
        immediately draws 1 card from the matching deck.
        <strong> You don’t draw after a turnover!</strong> Hands go back to 5+5 only after a goal,
        and <strong>whoever scored draws first</strong> from both decks.
      </p>
    </section>

    <section className="space-y-2">
      <H>5. Special rules and modern calls</H>
      <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
        <li><strong>Travel</strong> <em>(formerly Travelling)</em>: cancels the offense card without a roll (even a Free Throw or a Break).</li>
        <li><strong>Reset</strong> <em>(formerly Dump)</em>: cancels the throw without a roll, but <strong>has no effect on Breaks and Hucks</strong>.</li>
        <li><strong>Stall-Out</strong> <em>(formerly Stall)</em>: immediate turnover where the thrower stands (no roll). If they were trapped, the disc stays trapped.</li>
        <li><strong>Layout D</strong>: automatic interception, no roll, in the zone where the disc would land (even on a Free Throw).</li>
        <li>
          <strong>Sideline Trap</strong> <em>(formerly Trap)</em>: has no effect on Breaks, on Hucks
          or if the throw reaches the end zone (goal!). Otherwise the throw moves up one zone and
          traps the offense on the sideline: next turn it can play <strong>only a Break card</strong>.
          Without one: <strong>first stall</strong> (turnover in the same zone, still trapped); if the
          opponent has no Break either: <strong>second stall</strong> (the disc goes back to the first
          player, in the middle, one zone back).
        </li>
        <li>
          <strong>Break Backhand / Break Forehand</strong>: when completed, they break any Trap and
          give a <strong>Free Throw</strong> on the next turn (automatic for any throw except Hucks;
          the defense can only answer with <em>Layout D</em> or <em>Travel</em>, or pass without
          discarding).
        </li>
        <li>
          <strong>Lockdown Backhand / Forehand D</strong> <em>(formerly Hard Defense)</em>: +4, but{' '}
          <strong>only</strong> against normal Backhands/Forehands, not the Break versions.
        </li>
      </ul>
    </section>
  </>
);
