# Contribuire a Pocket Ultimate

Grazie per l'interesse nello sviluppo di **Pocket Ultimate**!

## Struttura del progetto

- `src/engine/` — Motore puro in TypeScript (nessuna dipendenza da React):
  - `types.ts`: tipi di stato, carte, azioni, viste pubbliche sanitizzate.
  - `cards.ts`: definizione delle 32 carte Attacco e 31 carte Difesa.
  - `engine.ts`: macchina a stati completa, regole speciali (SR), pescaggio e sanitizzazione multiplayer.
  - `bot.ts`: logica tattica della CPU.
  - `engine.test.ts`: suite Vitest con test deterministici su tutte le regole.
- `src/teams/` — Registro squadre (`index.ts`), squadre di default e template (`_template.ts.example`).
- `public/teams/` — Cartelle asset per loghi e foto delle carte di ogni squadra.
- `src/network/` — Trasporto WebRTC (`peerTransport.ts`), interfaccia astratta (`types.ts`) e controller unificato (`useGameController.ts`).
- `src/components/` — Componenti React + Tailwind CSS.
  - Il tavolo è uno solo, `GameTable.tsx`, e sta sempre in una schermata senza scroll. La variante Tailwind `desk:` (in `index.css`) lo dispone per i computer. Se lo modifichi, provalo almeno a 375×553 (iPhone con le barre di Safari), in orizzontale e a 1280×640 (portatile).

## Testi in italiano e in inglese

Ogni testo visibile ai giocatori va scritto nelle due lingue, uno accanto all’altro:

- nei componenti: `tr('Gioca', 'Play')` (da `src/i18n`), sempre durante il rendering;
- nel motore e nelle costanti: `text('Meta!', 'Goal!')`, poi mostrato con `pick(...)`. Online viaggiano così entrambe le lingue e ogni giocatore legge la sua;
- il regolamento è in `RulesIt.tsx` e `RulesEn.tsx`: vanno aggiornati insieme.

Il pannello admin resta in italiano.

## Flusso di lavoro consigliato

1. Crea un branch dedicato dalla `main` aggiornata:
   ```bash
   git checkout -b feat/nome-funzionalita
   ```
2. Apporta le modifiche e aggiungi test in `src/engine/engine.test.ts` se tocchi le regole o il bot.
3. Verifica sempre prima di aprire una Pull Request:
   ```bash
   npm test
   npm run build
   ```
4. Apri una Pull Request chiara descrivendo cosa è stato cambiato e come verificarlo.
