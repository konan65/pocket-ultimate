# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Giocatori e giocatrici di ultimate della ASD Libera Società del Frisbee (LSDF, Rimini) e amici, come nucleo. Il gioco deve essere comprensibile anche a chi non conosce l'ultimate e trova il link per caso. Si gioca quasi sempre dal telefono, in partite brevi: in pausa, a un torneo, a casa; da soli contro il computer, online in due (ognuno sul suo telefono) o in due sullo stesso telefono.

## Product Purpose
Webapp multiplayer di Pocket Ultimate, gioco di carte e dado sull'Ultimate Frisbee (63 carte: 32 Attacco, 31 Difesa). Serve a giocare una partita al volo e a far conoscere le regole del gioco originale. Una partita si vince a 3 punti; si può giocare una partita sola o al meglio delle 3.

## Operating Context
- Gioco originale di Palladino Production (Giò #14, Mauri #27, Cris #30, Cotarica Rimini, 2004). Diritti riservati: le note legali devono restare visibili.
- Squadre ufficiali LSDF, ciascuna con colori e (per alcune) stemma e foto personalizzate sulle carte.
- Italiano e inglese.
- Online: stanze con codice `PU-XXXX` e link `?room=`, senza backend (PeerJS). Modalità in due con schermata di protezione delle carte tra un turno e l'altro.
- Tutorial con Giorgio (la guida del gioco).

## Capabilities and Constraints
- App vera: React 19, Tailwind 4, Vite, pubblicata su GitHub Pages da `main`. Non si tocca senza una richiesta esplicita.
- `prototipo/` è un prototipo cliccabile separato (un solo file HTML, pannello di prova a destra), costruito con `python3 prototipo/build.py`. Riusa il motore vero del gioco (regole, bot, testi, disegno delle carte) impacchettato dentro l'HTML. Non viene mai pubblicato al posto del gioco.
- **Git:** nessun push né merge su `main`. Le modifiche si pubblicano su git solo quando lo dice l'utente. Nessuna PR senza richiesta.
- Ruolo unico nel prototipo: utente. L'area admin non è nel prototipo.
- Non ancora decisa: una libreria o un design system. Il prototipo ha il suo stile (chiaro, lavanda e viola, tasselli arrotondati).

## Brand Commitments
Nome «Pocket Ultimate». Logo disponibile solo per LSDF (`public/teams/lsdf-mix/logo.png`); non esiste un logo di Pocket Ultimate. Personaggio guida: Giorgio (`public/tutorial/`).

## Evidence on Hand
Regolamento completo (it/en) nel gioco; 9 squadre in `public/teams/manifest.json`; carte dipinte in canvas (`src/art/`). Non ci sono dati d'uso, recensioni o testimonianze: non inventarli.

## Product Principles
- Chi non conosce l'ultimate deve poter iniziare a giocare in pochi tocchi.
- Una sola cosa importante per schermata; tutto il resto in un passo successivo o in una scheda.
- Il dado e le carte sono il cuore: si vedono e si toccano, senza testo da leggere prima.
- Le regole del gioco originale non si cambiano per comodità di interfaccia.
- Le animazioni non sono mai istantanee: ogni cambiamento (carta giocata, carta che esce, disco, punto, dado) deve restare visibile il tempo di capire cosa è successo. Con «riduci movimento» restano i cambi di stato, senza spostamenti.

## Accessibility & Inclusion
Telefono come dispositivo principale: aree da toccare di almeno 44 px, testo leggibile, rispetto di «riduci animazioni». Lingua italiana e inglese.
