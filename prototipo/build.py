"""Costruisce prototipo/index.html: un solo file, CSS e JS inline, immagini in data URI.
Uso: python3 prototipo/build.py   (dalla radice della repo)"""
import base64, io, json, os
from PIL import Image

R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
P = os.path.join(R, 'prototipo')
SRC = os.path.join(P, 'sorgente')


def uri(im, fmt, mime, **kw):
    b = io.BytesIO(); im.save(b, fmt, **kw)
    return f'data:{mime};base64,' + base64.b64encode(b.getvalue()).decode()


# carte vere del gioco, ridotte (le foto originali sono 600x450)
IMG = {}
for f in sorted(os.listdir(f'{R}/public/cards/default')):
    im = Image.open(f'{R}/public/cards/default/{f}').convert('RGB'); im.thumbnail((240, 180))
    IMG[f[:-4]] = uri(im, 'JPEG', 'image/jpeg', quality=62, optimize=True)

# stemmi delle squadre che ne hanno uno
LOGOS = {}
for t in sorted(os.listdir(f'{R}/public/teams')):
    d = f'{R}/public/teams/{t}'
    if not os.path.isdir(d): continue
    for g in os.listdir(d):
        if g.startswith('logo') and g.endswith('.png'):
            im = Image.open(f'{d}/{g}').convert('RGBA'); im.thumbnail((96, 96))
            LOGOS[t] = uri(im, 'PNG', 'image/png', optimize=True)

css = open(f'{SRC}/style.base.css').read() + '\n' + open(f'{SRC}/style.pu.css').read()
js = open(f'{SRC}/app.js').read()
data = 'const IMG=' + json.dumps(IMG) + ',LOGOS=' + json.dumps(LOGOS) + ';'

seg = lambda label: f'<div class="seg" role="group" aria-label="{label}"><button type="button" data-a="role" data-v="u">Utente</button><button type="button" data-a="role" data-v="a">Admin</button></div>'
sw = lambda i, t, d, a: f'<section><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><h2>{t}</h2><p class="s20 t2">{d}</p></div><button type="button" role="switch" class="sw" id="{i}" aria-label="{t}" data-a="{a}"><i></i></button></div></section>'
sc = lambda a, v, l: f'<button type="button" class="btn outline M" data-a="{a}" data-v="{v}">{l}</button>'

html = f'''<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Pocket Ultimate, prototipo</title>
<meta name="claude:search" content="Prototipo cliccabile dell'app mobile di Pocket Ultimate, il gioco di carte sull'Ultimate Frisbee. Si prova come utente o come admin: scelta della squadra, partita contro la CPU, online con codice stanza, in due sullo stesso telefono, proposta di foto per le carte; area admin con approvazione delle foto, squadre e admin autorizzati. Telefono a sinistra, pannello di prova con attività e note a destra.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap">
<style>{css}</style></head><body>
<div id="stage">
<div id="bar">{seg('Prova come')}<button type="button" class="btn M" data-a="panel">Prova</button></div>
<div id="phone" data-figma="Mobile / 390x844"><div id="app"></div><div id="ov"></div><div id="toast" role="status" aria-live="polite"></div></div>
<aside id="panel" aria-label="Pannello di prova">
<div style="display:flex;justify-content:space-between;align-items:center"><div><h1>Prova Pocket Ultimate</h1><p class="t2">Schermata: <b class="m" style="color:var(--text)" id="where"></b></p></div><button type="button" class="btn M only-m" data-a="panel">Chiudi</button></div>
<section><h2>Usa l’app come</h2>{seg('Usa l’app come')}<p class="s20 t2">I ruoli condividono i dati: una foto proposta dall’utente arriva all’admin, e la risposta dell’admin torna all’utente. Le squadre nuove compaiono a tutti.</p></section>
<details class="pd"><summary><span>Cose da provare</span><span class="t2" id="tn"></span><i aria-hidden="true"></i></summary><div class="pdb"><ul class="tests" id="tests"></ul></div></details>
<details class="pd"><summary><span>Parti da</span><i aria-hidden="true"></i></summary><div class="pdb"><h2 class="s20 t2">Utente</h2><div class="codes">{sc('start','first','Primo accesso')}{sc('start','home','Home')}{sc('start','cpu','Partita contro la CPU')}{sc('start','match','Punto decisivo, 2–2')}{sc('start','hot','Partita in due')}{sc('start','room','Stanza online in attesa')}{sc('start','online','Stanza online pronta')}{sc('start','win','Fine partita, vittoria')}{sc('start','lose','Fine partita, sconfitta')}{sc('start','photos','Le mie foto')}</div><h2 class="s20 t2">Admin</h2><div class="codes">{sc('start','alogin','Accesso')}{sc('start','adm','Dashboard con foto da guardare')}{sc('start','admEmpty','Dashboard, niente da fare')}</div><p class="s20 t2">Partita ai 3 punti, regole semplificate. Giocatori, squadre, foto e indirizzi sono di esempio.</p></div></details>
<details class="pd"><summary><span>Simula il telefono</span><i aria-hidden="true"></i></summary><div class="pdb"><section><h2>Telefono</h2><div class="seg" role="group" aria-label="Telefono"><button type="button" data-a="os" data-v="ios">iPhone</button><button type="button" data-a="os" data-v="and">Android</button></div></section>{sw('web','Aperta dal browser','Spento: aperta dalla schermata Home, come app','web')}{sw('offl','Senza connessione','Prova gli invii falliti, la partita online e il «Riprova»','offl')}{sw('deny','Account non autorizzato','Prova l’accesso admin con un account che non è nell’elenco','deny')}</div></details>
<details class="pd"><summary><span>Dati di esempio</span><i aria-hidden="true"></i></summary><div class="pdb"><section><h2>Partita online</h2><div class="codes">{sc('simOpp','','Un avversario entra nella stanza')}</div><p class="s20 t2">Se hai creato una stanza, fa entrare un avversario. Per entrare tu in una stanza usa il codice PU-4821 (PU-9999 è piena).</p></section><section><h2>Foto</h2><div class="codes">{sc('simPhoto','','Arriva una foto da un giocatore')}</div><p class="s20 t2">Passa ad Admin per guardarla. Puoi anche caricare foto tue: restano nel browser e non vengono inviate.</p></section></div></details>
<details class="pd"><summary><span>Note</span><span class="t2" id="ncount"></span><i aria-hidden="true"></i></summary><div class="pdb"><label for="note" class="s20 t2">Nota su questa schermata</label><textarea id="note" rows="2" placeholder="Cosa cambieresti qui?"></textarea><div class="codes"><button type="button" class="btn M" data-a="note">Aggiungi nota</button><span id="cn" hidden><button type="button" class="btn outline M" data-a="copyNotes">Copia tutte</button></span></div><ul id="notes"></ul></div></details>
<section><button type="button" class="btn ghost M" style="align-self:flex-start;margin-left:-12px" data-a="reset">Ricomincia da capo</button></section>
</aside></div>
<input type="file" id="file" accept="image/*" hidden>
<script>
{data}
{js}</script></body></html>'''

out = f'{P}/index.html'
open(out, 'w').write(html)
print(len(html) // 1024, 'KB')
