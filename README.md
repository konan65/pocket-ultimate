# Pocket Ultimate

Webapp multiplayer del celebre gioco di carte sull'Ultimate Frisbee **Pocket Ultimate**, gioco originale di **Palladino Production** (*Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004*) adattato con la terminologia dell'Ultimate moderno.

## Funzionalità principali

- **Regole fedeli all'originale (63 carte):**
  - **32 carte Attacco** (rosse) e **31 carte Difesa** (blu) in due mazzi sempre separati.
  - Gestione completa di **Pull** (compreso il tiro da 6 con Opzione A *Trap in End Zone* / Opzione B *Test ricezione*), **Handblock** (dado 1), **Free Throw** su *Break Backhand / Break Forehand*, **Sideline Trap** (inclusi Primo e Secondo Stall), **Travel**, **Reset**, **Stall-Out**, **Layout D**, e **Huck / Break Huck** con difficoltà dinamica in base alla zona del campo.
  - **Terminologia Ultimate moderna:** *Travelling → Travel*, *Dump → Reset*, *Knife → Blade*, *Trap → Sideline Trap*, *Stall → Stall-Out*, *Hard Defense → Lockdown Defense*, *Break-Mark → Break*.
- **3 Modalità di gioco:**
  - **Online P2P (WebRTC / PeerJS):** crea una stanza (`PU-XXXX`), condividi il codice o il link `?room=...` e gioca da browser senza bisogno di backend.
  - **Contro CPU:** sfida l'intelligenza artificiale tattica in locale.
  - **Locale 2P (Hotseat):** sfida sullo stesso dispositivo con schermata di protezione delle carte tra un turno e l'altro.
- **Squadre ASD Libera Società del Frisbee (LSDF) & Foto Personalizzabili:**
  - 7 squadre ufficiali LSDF selezionabili:
    - **Cotarica Grandes** (`Open`)
    - **Gremlins** (`Open`, `Mixed`)
    - **Tequila Boom Boom** (`Women`)
    - **Tequila Boom Lady** (`Women`)
    - **Cota King** (`Open`)
    - **Cotequila** (`Mixed`)
    - **Bronx In Love** (`Mixed`)
  - **LSDF Mix:** squadra speciale che pesca automaticamente le foto personalizzate dalle altre 7 squadre dell'ASD.
  - Ogni squadra supporta foto dedicate (anche multiple per la stessa carta) in `public/teams/<team-id>/cards/`.

---

## Avvio in locale

Requisiti: Node.js 20+ e npm.

```bash
npm install
npm run dev
```

Per eseguire i test automatici sul motore di gioco e la build di produzione:

```bash
npm test
npm run build
```

---

## Come aggiungere nuove squadre o immagini personalizzate

1. Crea una cartella in `public/teams/<team-id>/` (es. `public/teams/cota-j/`) e inserisci:
   - `logo.png` (stemma squadra)
   - `cards/<card-id>.jpg` per le carte che vuoi personalizzare (es. `huck.jpg`, `layout_d.jpg`, `forehand.jpg`, ecc.).
2. Copia `src/teams/_template.ts.example` in `src/teams/<team-id>.ts` e compila nome, città, colori e i percorsi delle immagini (le carte senza foto useranno automaticamente l'SVG con i colori della squadra).
3. Registra la nuova squadra in `src/teams/index.ts` aggiungendola all'array `TEAMS`.

Elenco completo dei `card-id`:
- **Attacco:** `backhand`, `forehand`, `hammer`, `scoober`, `break_backhand`, `break_forehand`, `blade`, `huck`, `break_huck`
- **Difesa:** `backhand_d`, `forehand_d`, `hammer_d`, `scoober_d`, `break_backhand_d`, `break_forehand_d`, `blade_d`, `lockdown_backhand_d`, `lockdown_forehand_d`, `travel`, `reset`, `stall_out`, `sideline_trap`, `layout_d`

---

## Deploy su GitHub Pages

Il workflow [`.github/workflows/ci-deploy.yml`](.github/workflows/ci-deploy.yml) esegue test e build a ogni push/PR e pubblica automaticamente `dist/` su GitHub Pages al push su `main` (è sufficiente abilitare **Settings → Pages → Source: GitHub Actions** nella repository).

---

## Proprietà Intellettuale & Crediti

- **© Palladino Production — Tutti i diritti riservati.**
- Concept, nome **"Pocket Ultimate"**, regolamento e struttura delle carte sono creazione originale di **Palladino Production** (*Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004*), certificata con data certa tramite deposito con raccomandata.
- È vietata qualsiasi riproduzione, appropriazione, distribuzione o sfruttamento commerciale non autorizzato del gioco, del regolamento e del concept originale senza consenso scritto di **Palladino Production**.
- **Spirit of the Game:** rispetta le regole, non guardare le carte dell'avversario e divertiti anche fuori dal campo!
