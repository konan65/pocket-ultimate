import React from 'react';

/** Italian version of the rules: keep it in step with RulesEn. */
export const RulesIt: React.FC = () => (
  <>
    <section className="space-y-2">
      <h3 className="text-base font-extrabold text-amber-300">
        1. Materiale & Mazzi separati
      </h3>
      <p>
        <strong>Pocket Ultimate</strong> utilizza due mazzi sempre separati:
        <strong> 32 carte Attacco</strong> (rosse) e <strong>31 carte Difesa</strong> (blu),
        un dado d6, un disco bifacciale e il campo diviso in 4 zone (due End Zone e due metà campo).
        All’inizio ogni giocatore riceve <strong>5 carte Attacco</strong> e{' '}
        <strong>5 carte Difesa</strong>.
      </p>
    </section>

    <section className="space-y-2">
      <h3 className="text-base font-extrabold text-amber-300">
        2. Il Pull (inizio di ogni punto)
      </h3>
      <p>
        <strong>Chi comincia?</strong> Prima della partita si lanciano in aria due dischi e uno dei
        due giocatori chiama <strong>uguali</strong> o <strong>diversi</strong>. Se indovina sceglie
        lui se attaccare o difendere, altrimenti sceglie l’avversario. Poi la difesa tira il dado per il Pull:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-slate-300">
        <li><strong>Dado 1:</strong> l’attacco parte nella metà campo difensiva (a 1 passo dalla meta!).</li>
        <li><strong>Dado 2:</strong> l’attacco parte nella propria metà campo.</li>
        <li><strong>Dado 3, 4 o 5:</strong> l’attacco parte nella propria End Zone.</li>
        <li>
          <strong>Dado 6 (Pull perfetto):</strong> la difesa sceglie tra:
          <ul className="mt-1 list-[circle] space-y-0.5 pl-5">
            <li><strong>Trap:</strong> l’attacco parte dalla propria End Zone ma <em>intrappolato</em> (Sideline Trap): può giocare solo una carta Break.</li>
            <li><strong>Ricezione:</strong> l’attacco tira il dado: con <strong>1 o 2</strong> il disco cade e passa alla difesa, a un passo dalla meta; con <strong>3–6</strong> lo prende e parte dal centro della propria End Zone.</li>
          </ul>
        </li>
      </ul>
    </section>

    <section className="space-y-2">
      <h3 className="text-base font-extrabold text-amber-300">
        3. Svolgimento e Passaggi completi
      </h3>
      <p>
        L’attaccante gioca una carta Attacco e il difensore risponde con una carta Difesa.
        Ogni lancio ha un <strong>numero da fare al dado</strong>: per esempio <em>Lama</em> riesce con <strong>3 o più</strong>. I lanci <strong>sicuri</strong> riescono senza tirare.
      </p>
      <p>
        Una difesa efficace contro quel lancio <strong>alza il numero</strong>: <em>D sulla lama</em> vale +2, quindi contro <em>Lama</em> serve <strong>5 o più</strong> (3 + 2). Anche un lancio sicuro, se la difesa è quella giusta, va tirato: <em>Rovescio</em> contro <em>D sul rovescio</em> (+3) riesce con <strong>3 o più</strong>. Se la difesa non è efficace, il numero non cambia.
      </p>
      <p>
        In caso di lancio fallito: con <strong>dado 1 (Handblock)</strong> il turnover avviene nella zona del lanciatore (se era nella propria End Zone si sposta nella metà campo che aveva davanti, mantenendo un’eventuale Trap); con <strong>dado 2 o più</strong> il turnover avviene nella zona in cui il disco sarebbe arrivato.
      </p>
    </section>

    <section className="space-y-2">
      <h3 className="text-base font-extrabold text-amber-300">
        4. Pesca delle carte
      </h3>
      <p>
        Durante un punto, ogni volta che una mano scende a <strong>2 carte</strong>, il giocatore pesca subito 1 carta dal mazzo corrispondente.
        <strong> Non si pesca dopo un turnover!</strong> Le mani vengono riportate a 5+5 solo dopo una meta, e <strong>chi ha segnato pesca per primo</strong> da entrambi i mazzi.
      </p>
    </section>

    <section className="space-y-2">
      <h3 className="text-base font-extrabold text-amber-300">
        5. Regole Speciali e Chiamate Moderne
      </h3>
      <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
        <li><strong>Travel</strong> <em>(ex Travelling)</em>: annulla la carta Attacco senza tiro di dado (valido anche contro Free Throw e Buco).</li>
        <li><strong>Reset</strong> <em>(ex Dump)</em>: annulla il lancio senza tiro di dado, ma <strong>non ha effetto su Buco e Sparone</strong>.</li>
        <li><strong>Stall out</strong> <em>(ex Stall)</em>: turnover immediato nella posizione del lanciatore (senza dado). Se era intrappolato, resta intrappolato.</li>
        <li><strong>Layout D</strong>: intercetto automatico senza dado nella zona di arrivo (valido anche su Free Throw).</li>
        <li>
          <strong>Trappato linea</strong> <em>(ex Trap)</em>: non si applica su Buco, Sparone o se il lancio porta in End Zone (meta!). Altrimenti il lancio avanza di 1 zona e intrappola l’attacco sulla linea laterale: al turno dopo può giocare <strong>solo una carta Buco</strong>. Se non ne ha: <strong>Primo Stall</strong> (turnover nella stessa zona, sempre intrappolato); se anche l’avversario non ha Buco: <strong>Secondo Stall</strong> (torna al primo attaccante al centro, una zona indietro).
        </li>
        <li>
          <strong>Buco di rovescio / Buco di dritto</strong>: se completati, liberano da qualsiasi trappola e concedono un <strong>Free Throw</strong> al turno successivo (automatico per qualsiasi lancio tranne Sparone e Buco lungo; la difesa può rispondere solo con <em>Layout D</em>, <em>Travel</em> o passare senza scartare).
        </li>
        <li>
          <strong>D dura sul rovescio / D dura sul dritto</strong> <em>(ex Hard Defense)</em>: +4 ma funziona <strong>solo</strong> contro Rovescio/Dritto normali, non contro le varianti Buco.
        </li>
      </ul>
    </section>
  </>
);
