"""Costruisce prototipo/index.html: un solo file, CSS e JS inline, immagini e font in data URI.
Uso (dalla radice della repo):  python3 prototipo/build.py         -> prototipo/index.html (con il pannello di prova)
                                python3 prototipo/build.py --sito  -> prototipo/sito/index.html (solo l'app, senza pannello, note e scenari)
Il motore (regole, bot, testi, disegno delle carte) è il codice vero di src/, impacchettato con rolldown."""
import base64, io, json, os, subprocess, sys
from PIL import Image

SITO = '--sito' in sys.argv
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
P = os.path.join(R, 'prototipo')
SRC = os.path.join(P, 'sorgente')
GEN = os.path.join(SRC, '.gen')


def run(*a):
    subprocess.run(a, cwd=R, check=True)


os.makedirs(GEN, exist_ok=True)
run('npx', 'rolldown', '-c', 'prototipo/rolldown.motore.mjs')
run('npx', 'rolldown', '-c', 'prototipo/rolldown.regole.mjs')
run('node', 'prototipo/sorgente/.gen/regole.mjs', 'prototipo/sorgente/.gen/regole.json')
run('node', 'prototipo/icone.mjs', 'prototipo/sorgente/.gen/icone.json')


def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()


def thumb(path, size):
    im = Image.open(path).convert('RGBA'); im.thumbnail((size, size))
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()


man = json.load(open(f'{R}/public/teams/manifest.json'))
teams = []
for t in man['teams']:
    logo = t.get('logo')
    teams.append({
        'id': t['id'], 'name': t['name'], 'shortName': t['shortName'], 'divisions': t['divisions'],
        'colors': t['colors'], 'isMixTeam': bool(t.get('isMixTeam')),
        'cards': sum(len(v) for v in (t.get('cardArt') or {}).values()),
        'logo': thumb(f'{R}/public/teams/{logo[len("./teams/"):]}', 96) if logo else None,
    })

data = {
    'teams': teams,
    'icons': json.load(open(f'{GEN}/icone.json')),
    'rules': json.load(open(f'{GEN}/regole.json')),
    'logo': thumb(f'{R}/public/teams/lsdf-mix/logo.png', 360),
    'giorgio': 'data:image/webp;base64,' + b64(f'{R}/public/tutorial/giorgio-head.webp'),
    'scene': 'data:image/webp;base64,' + b64(f'{R}/public/tutorial/giorgio.webp'),
}
SITO_CSS = '''*{box-sizing:border-box}html,body{height:100%;margin:0}body{background:#efedf4}button,input,textarea{font:inherit;color:inherit}
#stage{height:100%;display:flex;align-items:center;justify-content:center}
#phone{position:relative;flex:none;width:390px;height:844px;border-radius:40px;overflow:hidden;container-type:size;background:#efedf4;box-shadow:0 0 0 1px #d9d2ea,0 24px 60px rgba(76,34,168,.25)}
@media(max-width:480px){#phone{flex:1;width:100%;height:100%;border-radius:0;box-shadow:none}}
@media(prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition:none!important}}'''
css = open(f'{SRC}/style.css').read() + '\n' + (SITO_CSS if SITO else open(f'{SRC}/panel.css').read())
engine = open(f'{GEN}/motore.js').read()
js = open(f'{SRC}/app.js').read()

sc = lambda v, l: f'<button type="button" class="pb" data-a="start" data-v="{v}">{l}</button>'
html = f'''<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Pocket Ultimate, prototipo</title>
<meta name="claude:search" content="Prototipo cliccabile dell'app mobile di Pocket Ultimate, il gioco di carte sull'Ultimate Frisbee, nella grafica «tavolo» del gioco vero. Solo ruolo utente: scelta squadra, partita contro il computer, online con codice stanza, in due sullo stesso telefono, regole e tutorial. Telefono a sinistra, pannello di prova con attività e note a destra.">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&display=swap">
<style>{css}</style></head><body>
<div id="stage">
<div id="bar"><button type="button" class="pb solid" data-a="panel">Prova</button></div>
<div id="phone" data-figma="Mobile / 390x844"><div id="app"></div><div id="ov"></div><div id="toast" role="status" aria-live="polite"></div></div>
<aside id="panel" aria-label="Pannello di prova">
<div style="display:flex;justify-content:space-between;align-items:center"><div><h1>Prova Pocket Ultimate</h1><p class="t2" style="margin:0">Schermata: <b class="mono" style="color:var(--tx)" id="where"></b></p></div><button type="button" class="pb only-m" data-a="panel">Chiudi</button></div>
<details class="pd" open><summary><span>Cose da provare</span><span class="t2" id="tn"></span><i aria-hidden="true"></i></summary><div class="pdb"><ul class="tests" id="tests"></ul></div></details>
<details class="pd"><summary><span>Parti da</span><i aria-hidden="true"></i></summary><div class="pdb"><div class="codes">{sc('L00','Caricamento')}{sc('L01','Home')}{sc('L10','Da solo, squadre')}{sc('L02','Menu squadre')}{sc('L03','Online, crea')}{sc('J00','Online, entra')}{sc('L04','In due')}{sc('L08','Scheda Impara')}{sc('L09','Scheda Altro')}{sc('L05','Partita in sospeso')}{sc('L07','Impara con Giorgio')}{sc('L06','Regole')}</div>
<h2 class="s20 t2">Tavolo</h2><div class="codes">{sc('M01','Tira il pull')}{sc('M02','Attacchi')}{sc('M03','Carta scelta')}{sc('M04','Difendi')}{sc('M05','Lancio per la meta')}{sc('M06','Pull perfetto (6)')}{sc('G01','Meta segnata')}{sc('F01','Vittoria')}{sc('F02','Sconfitta')}{sc('H01','Passa il telefono')}</div>
<h2 class="s20 t2">Al meglio delle 3</h2><div class="codes">{sc('B02','Partita 2 di 3')}{sc('B01','Partita vinta, serie aperta')}{sc('B03','Serie vinta')}{sc('B04','Serie persa')}</div>
<h2 class="s20 t2">Online</h2><div class="codes">{sc('R01','Stanza creata')}{sc('R02','Avversario arrivato')}{sc('R03','Server non raggiungibile')}{sc('J01','Entro con PU-4821')}{sc('J02','Stanza piena')}{sc('J03','Stanza non trovata')}{sc('D02','Connessione persa')}</div>
<p class="s20 t2">Ogni partita si vince a 3 punti (singola o al meglio delle 3). Regole, bot e carte sono quelli del gioco vero; giocatori, stanze e connessione sono simulati.</p></div></details>
<details class="pd"><summary><span>Simula</span><i aria-hidden="true"></i></summary><div class="pdb"><section><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><h2>Senza connessione</h2><p class="s20 t2" style="margin:0">Prova la stanza online e la partita online quando la rete cade</p></div><button type="button" role="switch" class="sw" id="offl" aria-label="Senza connessione" aria-checked="false" data-a="offl"><i></i></button></div></section></div></details>
<details class="pd"><summary><span>Dati di esempio</span><i aria-hidden="true"></i></summary><div class="pdb"><section><h2>Partita online</h2><div class="codes"><button type="button" class="pb" data-a="simOpp">Un avversario entra nella stanza</button></div><p class="s20 t2">Se hai creato una stanza, fa entrare un avversario. Per entrare tu in una stanza usa il codice PU-4821 (PU-9999 è piena, gli altri non esistono).</p></section></div></details>
<details class="pd"><summary><span>Note</span><span class="t2" id="ncount"></span><i aria-hidden="true"></i></summary><div class="pdb"><label for="note" class="s20 t2">Nota su questa schermata</label><textarea id="note" rows="2" placeholder="Cosa cambieresti qui?"></textarea><div class="codes"><button type="button" class="pb solid" data-a="note">Aggiungi nota</button><span id="cn" hidden><button type="button" class="pb" data-a="copyNotes">Copia tutte</button></span></div><ul id="notes"></ul></div></details>
<section><button type="button" class="pb ghost" style="align-self:flex-start" data-a="reset">Ricomincia da capo</button></section>
</aside></div>
<script>window.DATA={json.dumps(data, ensure_ascii=False)};</script>
<script>{engine}</script>
<script>
{js}</script></body></html>'''

if SITO:
    import re
    html = re.sub(r'<div id="bar">.*?</div>\n', '', html, count=1, flags=re.S)
    html = re.sub(r'<aside id="panel".*?</aside>', '', html, count=1, flags=re.S)
    html = re.sub(r'<meta name="claude:search"[^>]*>\n', '', html, count=1)
    html = html.replace('<title>Pocket Ultimate, prototipo</title>', '<title>Pocket Ultimate</title>')
    html = html.replace('<script>window.DATA=', '<script>window.SITO=true;window.DATA=', 1)
    assert 'id="panel"' not in html and 'Pannello di prova' not in html and 'id="notes"' not in html
    os.makedirs(f'{P}/sito', exist_ok=True)
    out = f'{P}/sito/index.html'
else:
    out = f'{P}/index.html'
open(out, 'w').write(html)
print(len(html) // 1024, 'KB')
