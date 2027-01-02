(()=>{
'use strict';
/* Pocket Ultimate, prototipo (solo utente). Replica ?grafica=tavolo del gioco vero.
   Regole, bot, testi e disegno delle carte sono il codice vero del gioco (window.PU); l'interfaccia è riscritta qui.
   Online e suoni sono simulati. Stato S (salvato), gioco G (in memoria), tavolo T (interfaccia del tavolo). */
const PU=window.PU, D=window.DATA;
const $=(q,r=document)=>r.querySelector(q), $$=(q,r=document)=>[...r.querySelectorAll(q)];
/* animazioni: mai istantanee, sempre leggibili. Solo transform/opacity; con «riduci movimento» restano i cambi di stato senza spostamenti */
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE='cubic-bezier(.23,1,.32,1)', EASE_IO='cubic-bezier(.77,0,.175,1)';
const setHtml=(el,h)=>{if(!el||el._h===h)return false;el._h=h;el.innerHTML=h;return true};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(a,b)=>PU.tr(a,b);
const ic=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${D.icons[n]||''}</svg>`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TEAMS=D.teams, team=id=>TEAMS.find(x=>x.id===id)||TEAMS[0];
const KEY='pocket-ultimate-proto-3';
const LIM=3;   // punti massimi di una partita
const fmtName=f=>f==='bo3'?t('Al meglio delle 3','Best of 3'):t('Partita singola','Single match');
const fmtHint=f=>f==='bo3'?t('3 partite da 3 punti','3 matches of 3 points'):t('Si vince a 3 punti','First to 3 points');

/* ---------- stato salvato ---------- */
const fresh=()=>({v:3,lang:'it',seen:false,mode:'cpu',t1:'cotarica-grandes',t2:'tequila-boom-boom',fmt:'single',pend:false,offl:false,notes:[],done:{}});
let S=fresh();
try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&x.v===3)S={...S,...x}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
PU.setLang(S.lang||'it');
const done=k=>{if(!S.done[k]){S.done[k]=1;save();tests()}};

/* ---------- interfaccia ---------- */
let scr='lobby', R=null;            // schermata: lobby | room | join | table; R = stanza online
const U0=()=>({dd:null,flt:'Tutte',code:'',err:null,copied:false,tab:'play',setup:false,join:false});
let U=U0();
let O=[];                           // finestre aperte (la più recente sopra)
let G=null;                         // partita
let T={};                           // interfaccia del tavolo
let focusBack=null;
const toast=m=>{const e=$('#toast');e.textContent=m;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>{e.style.opacity=0},2800)};
const clearTT=()=>[T.dpT,T.holdT,T.nudgeT,T.momT,T.pullT,T.flyT,T.touchT].forEach(clearTimeout);

/* ======================= LOBBY ======================= */
const avatar=tm=>tm.logo?`<span class="av img"><img src="${tm.logo}" alt=""></span>`:`<span class="av" aria-hidden="true" style="background:linear-gradient(135deg,${tm.colors.primary},${tm.colors.secondary})">${esc(tm.shortName)}</span>`;
function teamRow(tm){
  const badges=tm.isMixTeam?`<i class="b-Mix">${t('Mix foto LSDF','LSDF photo mix')}</i>`:tm.divisions.map(d=>`<i class="b-${d}">${d}</i>`).join('');
  const cam=tm.cards>0?`<u title="${t('Carte con foto della squadra','Cards with team photos')}">${ic('camera')}${tm.cards}/23</u>`:'';
  return `<span class="row2">${avatar(tm)}<span><span class="nm">${esc(tm.name)}${tm.isMixTeam?ic('sparkles'):''}</span><span class="bd">${badges}${cam}</span></span></span>`;
}
function teamSelect(id,label,sel,taken){
  const tm=team(sel), open=U.dd===id;
  const list=TEAMS.filter(x=>U.flt==='Tutte'||x.isMixTeam||x.divisions.includes(U.flt));
  return `<div class="ts"><span class="lbl" id="l-${id}">${label}</span>
  <button type="button" class="tr" data-a="dd" data-v="${id}" data-k="dd-${id}" aria-haspopup="listbox" aria-expanded="${open}" aria-label="${esc(label)}: ${esc(tm.name)}">${teamRow(tm)}${ic('chevron-down')}</button>
  ${open?`<div class="dd"><div class="fl" role="group" aria-label="${t('Filtra per divisione','Filter by division')}">${['Tutte','Open','Women','Mixed'].map(f=>`<button type="button" data-a="flt" data-v="${f}" aria-pressed="${U.flt===f}">${f==='Tutte'?t('Tutte','All'):f}</button>`).join('')}</div>
  <div class="ls" role="listbox" aria-labelledby="l-${id}">${list.map(x=>{const a=x.id===sel,tk=x.id===taken&&!a;return `<button type="button" class="opt" role="option" aria-selected="${a}" data-a="pick" data-w="${id}" data-v="${x.id}" ${tk?'disabled':''}>${teamRow(x)}${tk?`<span class="tk">${t('Già scelta','Taken')}</span>`:''}${a?ic('check','ok'):''}</button>`}).join('')}</div></div>`:''}</div>`;
}
const langSw=()=>`<div class="lang" role="group" aria-label="${t('Lingua','Language')}">${[['it','IT','Italiano'],['en','EN','English']].map(([i,l,n])=>`<button type="button" lang="${i}" aria-pressed="${PU.getLang()===i}" aria-label="${n}" title="${n}" data-a="lang" data-v="${i}">${l}</button>`).join('')}</div>`;
const footer=()=>`<footer><div class="f1"><span style="display:inline-flex;gap:8px;align-items:center">${ic('shield-check')}${t('© Palladino Production — Tutti i diritti riservati','© Palladino Production — All rights reserved')}</span><em>${t('Pocket Ultimate · Gioco originale','Pocket Ultimate · Original game')} (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004)</em></div>
<p>${t('Opera originale certificata con data certa (deposito tramite raccomandata). È vietata qualsiasi riproduzione, appropriazione, distribuzione o sfruttamento commerciale non autorizzato del gioco, del regolamento, delle meccaniche e del concept originale senza consenso scritto di','Original work with certified date (registered mail deposit). Any unauthorised copying, appropriation, distribution or commercial use of the game, its rules, mechanics and original concept is forbidden without written consent from')} <strong>Palladino Production</strong>.</p>
<p class="f3">${t('Foto predefinite delle carte: fotografie originali di azione e scatti di tornei internazionali via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), sostituibili con foto personalizzate per ciascuna squadra.','Default card photos: original action shots and pictures from international tournaments via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), replaceable with custom photos for each team.')}</p></footer>`;
const topbar=(title,back)=>`<div class="tb">${back?`<button type="button" class="back" data-a="${back}" aria-label="${t('Indietro','Back')}">${ic('arrow-left')}</button>`:''}<h1>${title}</h1></div>`;
const brand=()=>`<div class="brand"><div class="logo"><img src="${D.logo}" alt="LSDF"></div><div class="bt2"><h1>Pocket Ultimate</h1><span class="chip">ASD Libera Società del Frisbee · Rimini</span></div></div>`;
const giorgio=()=>`<button type="button" class="tut" data-a="tut"><img src="${D.giorgio}" alt="" width="240" height="267"><span><strong>${S.seen?t('Rivedi il tutorial','Replay the tutorial'):t('Impara con Giorgio','Learn with Giorgio')}</strong><small>${t('Le regole in tre schede, così parti sicuro','The rules in three cards, so you start confident')}</small></span><i class="go" aria-hidden="true">${ic('chevron-right')}</i></button>`;
const fmtPick=()=>`<div><span class="lbl" id="fl">${t('Formato','Format')}</span><div class="fmt" role="group" aria-labelledby="fl">${['single','bo3'].map(f=>`<button type="button" data-a="fmt" data-v="${f}" aria-pressed="${S.fmt===f}"><b>${fmtName(f)}</b><small>${fmtHint(f)}</small>${f==='bo3'?`<span class="dots3" aria-hidden="true"><i></i><i></i><i></i></span>`:`<span class="dots3" aria-hidden="true"><i></i></span>`}</button>`).join('')}</div></div>`;


const MODES=()=>[['cpu',t('Da solo','Solo'),t('Contro il computer','Against the computer'),'bot'],['online','Online',t('Ognuno dal suo telefono','Each on their own phone'),'globe'],['local',t('In due','Two players'),t('Stesso telefono, a turno','Same phone, taking turns'),'users']];
const legal=()=>`<div class="f1">${ic('shield-check')}<span>${t('© Palladino Production — Tutti i diritti riservati','© Palladino Production — All rights reserved')}</span></div><p class="f2">${t('Pocket Ultimate · Gioco originale','Pocket Ultimate · Original game')} (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004)</p>
<p>${t('Opera originale certificata con data certa (deposito tramite raccomandata). È vietata qualsiasi riproduzione, appropriazione, distribuzione o sfruttamento commerciale non autorizzato del gioco, del regolamento, delle meccaniche e del concept originale senza consenso scritto di','Original work with certified date (registered mail deposit). Any unauthorised copying, appropriation, distribution or commercial use of the game, its rules, mechanics and original concept is forbidden without written consent from')} <strong>Palladino Production</strong>.</p>
<p class="f3">${t('Foto predefinite delle carte: fotografie originali di azione e scatti di tornei internazionali via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), sostituibili con foto personalizzate per ciascuna squadra.','Default card photos: original action shots and pictures from international tournaments via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), replaceable with custom photos for each team.')}</p>`;

/* Home: solo la scelta di come giocare. Il resto sta nelle altre schede o nel passo successivo. */
function homeHTML(){
  return `<div class="page"><div class="wrap">${brand()}
  ${S.pend?`<div class="pend"><p>${t('Hai una partita online in sospeso.','You have an unfinished online match.')}</p><button type="button" class="go" data-a="resume">${t('Riprendi la partita','Resume the match')}</button><button type="button" class="no" data-a="forget">${t('No, lasciala perdere','No, forget it')}</button></div>`:''}
  ${!S.seen?giorgio():''}
  <h2 class="sec">${t('Come vuoi giocare?','How do you want to play?')}</h2>
  <div class="plist">${MODES().map(([i,l,h,c])=>`<button type="button" class="pm" data-a="mode" data-v="${i}" data-k="pm-${i}"><span class="pi">${ic(c)}</span><span class="pt"><b>${l}</b><small>${h}</small></span>${ic('chevron-right','cv')}</button>`).join('')}</div>
  </div></div>`;
}
/* Passo 2: squadre e formato, con il bottone sempre in vista in basso */
function setupHTML(){
  const m=S.mode, two=m==='local', name=MODES().find(x=>x[0]===m)[1];
  let body,cta='';
  if(m==='online'&&U.join){
    body=`<div class="box"><h3>${t('Hai un codice?','Got a code?')}</h3><p>${t('Scrivilo qui (es. PU-4K9M): la squadra la scegli dopo.','Type it here (e.g. PU-4K9M): you’ll pick your team next.')}</p><form class="jn" data-a="joinForm"><input type="text" id="jc" value="${esc(U.code)}" placeholder="PU-XXXX" aria-label="${t('Codice stanza','Room code')}" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"><button type="submit" ${U.code.trim()?'':'disabled'}>${t('Entra','Join')}</button></form></div>${U.err?`<div class="err" role="alert">${esc(U.err)}</div>`:''}`;
  }else{
    body=`<div class="tsg">${teamSelect('t1',m==='online'?t('La tua squadra','Your team'):t('Squadra 1 (tu)','Team 1 (you)'),S.t1,two?S.t2:null)}${m!=='online'?teamSelect('t2',m==='cpu'?t('Avversario (computer)','Opponent (computer)'):t('Squadra 2','Team 2'),S.t2,two?S.t1:null):''}</div>${fmtPick()}`;
    cta=`<div class="stick"><button type="button" class="cta" data-a="${m==='cpu'?'startCpu':m==='local'?'startLocal':'create'}">${m==='cpu'?t('Gioca','Play'):m==='local'?t('Gioca in due','Play with two'):t('Crea stanza online','Create online room')}</button></div>`;
  }
  return `<div class="page"><div class="wrap">${topbar(name,'back')}
  ${m==='online'?`<div class="seg2" role="group" aria-label="${t('Online','Online')}"><button type="button" data-a="joinTog" data-v="0" aria-pressed="${!U.join}">${t('Crea stanza','Create room')}</button><button type="button" data-a="joinTog" data-v="1" aria-pressed="${U.join}">${t('Entra con un codice','Join with a code')}</button></div>`:''}
  <div class="sets">${body}</div></div>${cta}</div>`;
}
function learnHTML(){
  return `<div class="page"><div class="wrap">${topbar(t('Impara','Learn'))}
  ${giorgio()}
  <button type="button" class="lc" data-a="rules"><span class="pi">${ic('book-open')}</span><span class="pt"><b>${t('Regolamento','Rules')}</b><small>${t('Mazzi, pull, lanci, difese e tutte le 63 carte','Decks, pull, throws, defenses and all 63 cards')}</small></span>${ic('chevron-right','cv')}</button></div></div>`;
}
function moreHTML(){
  return `<div class="page"><div class="wrap">${topbar(t('Altro','More'))}
  <div class="box"><h3>${t('Lingua','Language')}</h3><div class="lgrow">${langSw()}</div></div>
  <div class="box legal">${legal()}</div></div></div>`;
}
function lobbyHTML(){return U.setup?setupHTML():U.tab==='learn'?learnHTML():U.tab==='more'?moreHTML():homeHTML()}
function navSync(){
  let n=$('#nav');
  if(!n){n=document.createElement('nav');n.id='nav';$('#phone').insertBefore(n,$('#ov'))}
  const vis=scr==='lobby'&&!U.setup&&!SPL;
  n.hidden=!vis;n.setAttribute('aria-label',t('Navigazione','Navigation'));
  n.innerHTML=vis?[['play',t('Gioca','Play'),'gamepad-2'],['learn',t('Impara','Learn'),'graduation-cap'],['more',t('Altro','More'),'settings']].map(([k,l,i])=>`<button type="button" data-a="tab" data-v="${k}" ${U.tab===k?'aria-current="page"':''}>${ic(i)}<span>${l}</span></button>`).join(''):'';
  $('#app').classList.toggle('hasnav',vis);
}
/* schermata di caricamento con il logo */
let SPL=false;
function splash(){
  SPL=true;$('#splash')?.remove();
  const d=document.createElement('div');d.id='splash';d.setAttribute('role','status');
  d.innerHTML=`<div class="sp-in"><div class="sp-logo"><img src="${D.logo}" alt="LSDF"></div><h1>Pocket Ultimate</h1><p>${t('Carte e frisbee','Cards and frisbee')}</p><div class="sp-bar"><i></i></div><small>${t('Caricamento…','Loading…')}</small></div>`;
  $('#phone').append(d);$('#app').inert=true;navSync();
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  clearTimeout(U.spT);U.spT=setTimeout(endSplash,calm?500:2000);
  d.addEventListener('click',endSplash);
}
function endSplash(){
  const d=$('#splash');if(!d||d.classList.contains('out'))return;
  clearTimeout(U.spT);d.classList.add('out');
  setTimeout(()=>{d.remove();SPL=false;$('#app').inert=false;navSync();render()},300);
}

/* ---- stanza online: chi crea (R.role host) e chi entra (R.role guest) ---- */
const LEAVE=()=>'';
function roomHTML(){
  const wrap=b=>`<div class="page"><div class="wrap">${topbar(R.role==='host'&&!R.err?t('La tua stanza','Your room'):R.err?t('Stanza online','Online room'):t('Entra in una stanza','Join a room'),'leaveRoom')}<div class="rm">${b}</div></div></div>`;
  if(R.err)return wrap(`<p role="alert" class="bad">${esc(R.err)}</p>${LEAVE()}`);
  if(R.role==='host'){
    const arr=R.arrived;
    return wrap(`<h1 class="rt">${t('La tua stanza è pronta!','Your room is ready!')}</h1>
<p class="rs">${t(`L’hai creata tu: ora manda il link all’avversario. ${fmtName(R.fmt)}, ${fmtHint(R.fmt).toLowerCase()}.`,`You created it: now send your opponent the link. ${fmtName(R.fmt)}, ${fmtHint(R.fmt).toLowerCase()}.`)}</p>
<div class="tl">${teamSelect('t1',t('La tua squadra (puoi ancora cambiarla)','Your team (you can still change it)'),S.t1,null)}</div>
<div aria-live="polite" class="wait ${arr?'ok':''}">${arr?ic('circle-check'):ic('loader-circle','spin')}${arr?t('È arrivato! Sta scegliendo la squadra...','They’re here, picking a team...'):t('Aspetto il tuo avversario...','Waiting for your opponent...')}</div>
<div class="shr">
<button type="button" class="wa" data-a="chat" data-v="WhatsApp">${ic('message-circle')}WhatsApp</button>
<button type="button" class="tg" data-a="chat" data-v="Telegram">${ic('send')}Telegram</button>
<button type="button" class="o2 ${U.copied?'on':''}" data-a="copy">${U.copied?ic('check'):ic('copy')}${U.copied?t('Copiato!','Copied!'):t('Copia link','Copy link')}</button>
<button type="button" class="o2" data-a="share">${ic('share-2')}${t('Altre app','Other apps')}</button></div>
<p class="rs2">${t('Dopo l’invio torna su questa pagina: la partita parte da sola appena l’avversario ha scelto la squadra.','Then come back to this page: the match starts by itself as soon as your opponent has picked a team.')}</p>
<p class="code">${t('Codice della stanza:','Room code:')} <strong>${R.code}</strong></p>${LEAVE()}`);
  }
  // chi entra con un codice
  const host=team(R.hostTeam), taken=R.known?host.id:null, tid=R.tid||(taken==='tequila-boom-boom'?TEAMS.find(x=>x.id!==taken).id:'tequila-boom-boom'), isTaken=tid===taken;
  return wrap(`${R.known?`<div class="hav">${avatar(host)}</div><h1 class="rt">${t(`${host.name} ti sfida!`,`${host.name} challenges you!`)}</h1><p class="rs">${fmtName(R.fmt)}: ${fmtHint(R.fmt).toLowerCase()}.</p>`:`<h1 class="rt">${t('Sei stato sfidato!','You’ve been challenged!')}</h1>`}
<div class="tl">${teamSelect('t1',t('Scegli la tua squadra','Pick your team'),tid,taken)}</div>
${isTaken?`<p role="alert" class="bad">${t(`${host.name} l’ha già presa il tuo avversario: scegline un’altra.`,`Your opponent already has ${host.name}: pick another team.`)}</p>`:''}
${R.ready&&!isTaken?`<div class="wait ok big">${ic('loader-circle','spin')}${R.known?t('Si parte...','Here we go...'):t('Pronto! Manca solo l’avversario','Ready! Just waiting for your opponent')}</div>`:`<button type="button" class="cta big" data-a="guestGo" ${isTaken?'disabled':''}>${t('Gioca','Play')}</button>`}
${!R.known?`<p aria-live="polite" class="rs2">${R.failed?t(`Chi ti ha invitato non è sulla pagina del gioco (stanza ${R.code}). Tieni aperta questa pagina: appena torna, la partita parte da sola.`,`Whoever invited you isn’t on the game page (room ${R.code}). Keep this page open: the match starts by itself as soon as they’re back.`):t('Mi collego alla stanza...','Connecting to the room...')}</p>`:''}${LEAVE()}`);
}
const tutHTML=()=>{const P=[[t('Lo scopo','The goal'),t('Porta il disco nella End Zone avversaria e segna la meta. Una partita si vince a 3 punti. Puoi giocarne una sola o farla al meglio delle 3.','Carry the disc into your opponent’s end zone and score. A match is won at 3 points. Play a single one or best of 3.')],[t('Il Pull e il dado','The pull and the die'),t('Ogni punto parte dal Pull: tocca il dado. Dal risultato dipende da dove parte l’attacco. Con un 6 decidi tu come parte l’avversario.','Each point starts with the pull: tap the die. The result decides where the offense starts. On a 6 you decide how your opponent starts.')],[t('Attacco e difesa','Offense and defense'),t('Chi attacca gioca una carta Attacco e poi tira il dado: serve il numero indicato sulla carta. Chi difende risponde con una carta Difesa giusta e alza il numero da fare.','The attacker plays an offense card and rolls: the number on the card is needed. The defender answers with the right defense card and raises the number to roll.')]];
  const i=T.tut??0, p=P[i]; return `<div class="tutp" role="dialog" aria-modal="true" aria-label="Giorgio"><div class="sc"><img src="${D.scene}" alt=""></div><h2>${i+1}/3 · ${p[0]}</h2><p>${p[1]}</p><div class="dots">${P.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div><div style="display:flex;gap:8px"><button type="button" class="p2" data-a="tutClose">${t('Salta','Skip')}</button><button type="button" class="p1" data-a="tutNext" data-k="tn">${i<2?t('Avanti','Next'):t('Ora gioca','Play now')}</button></div></div>`};

/* ======================= DADO 3D (disegnato a mano, come Die3D) ======================= */
const FT={1:[0,0],2:[-90,0],3:[0,-90],4:[0,90],5:[90,0],6:[0,180]};
const FACES=[[1,[1,0,0],[0,1,0],[0,0,1]],[2,[1,0,0],[0,0,1],[0,-1,0]],[3,[0,0,-1],[0,1,0],[1,0,0]],[4,[0,0,1],[0,1,0],[-1,0,0]],[5,[1,0,0],[0,0,-1],[0,1,0]],[6,[-1,0,0],[0,1,0],[0,0,-1]]];
const PIPS={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
const STK={neutral:'#b9b0cf',success:'#2fc58f',fail:'#f0506e'};
const rot=([x,y,z],rx,ry)=>{const[sx,cx,sy,cy]=[Math.sin(rx),Math.cos(rx),Math.sin(ry),Math.cos(ry)],x1=x*cy+z*sy,z1=z*cy-x*sy;return[x1,y*cx-z1*sx,y*sx+z1*cx]};
const dieSVG=(v,size,hl='neutral',ms=0,tilt=false)=>`<svg class="dieb" data-die3d data-v="${v}" data-ms="${ms}" data-tilt="${tilt?1:''}" viewBox="-90 -90 180 180" width="${size*1.8}" height="${size*1.8}" style="margin:${-size*.4}px" role="img" ${tilt?'aria-hidden="true"':''} aria-label="${ms?t('Il dado rotola','The die is rolling'):t(`Dado: ${v}`,`Die: ${v}`)}">${FACES.map(([n])=>`<g data-f="${n}"><rect x="-50" y="-50" width="100" height="100" rx="14" fill="#cbd5e1"/><rect x="-48" y="-48" width="96" height="96" rx="14" fill="#f8fafc" stroke="${STK[hl]}" stroke-width="${hl==='neutral'?2:6}"/>${PIPS[n].map(c=>`<circle cx="${(c%3-1)*26}" cy="${(Math.floor(c/3)-1)*26}" r="${n===1?14:10}" fill="${n===1?'#f0506e':'#2c2140'}"/>`).join('')}<rect data-sh x="-50" y="-50" width="100" height="100" rx="14" fill="#0f172a" opacity="0"/></g>`).join('')}</svg>`;
function startDice(root=document){
  $$('svg[data-die3d]',root).forEach(svg=>{
    if(svg._on)return; svg._on=1;
    const v=+svg.dataset.v, ms=+svg.dataset.ms, tilt=svg.dataset.tilt==='1', gs=$$('g[data-f]',svg);
    const draw=(rxd,ryd)=>{const rx=rxd*Math.PI/180,ry=ryd*Math.PI/180;FACES.forEach(([n,u,w,nn],i)=>{const g=gs[i],nm=rot(nn,rx,ry),vis=nm[2]>.001;g.style.display=vis?'':'none';if(!vis)return;const r=rot(u,rx,ry),d=rot(w,rx,ry);g.setAttribute('transform',`matrix(${[r[0],r[1],d[0],d[1],nm[0]*50,nm[1]*50].map(k=>k.toFixed(4)).join(' ')})`);$('[data-sh]',g).setAttribute('opacity',((1-nm[2])*.45).toFixed(3))})};
    const [rx,ry]=FT[v]||FT[1];
    if(!ms){tilt?draw(rx-24,ry+32):draw(rx,ry);return}
    const turns=Math.max(2,Math.round(ms/1000*1.4)), calm=matchMedia('(prefers-reduced-motion:reduce)').matches, t0=performance.now();
    const step=now=>{const k=Math.min(1,Math.max(0,(now-t0)/ms)),e=1-(1-k)**2.6;if(calm){const left=Math.ceil((1-e)*Math.round(ms/130));draw(...FT[((v-1+left*5)%6)+1])}else{const b=1-e;draw(rx-(360*turns+70)*b,ry-(360*turns-50)*b)}if(k<1&&svg.isConnected)requestAnimationFrame(step)};
    step(t0);
  });
}

/* ======================= PARTITA ======================= */
const ROLL_MS=1900, GOAL_MS=3000, FLIGHT=1600, VERDICT=1000, APPROACH=1700, CLASH_HOLD=1150, DRAW_DELAY=1300, LANDED=800, SHOW_MOMENT=2200;
const isGoalAttempt=b=>b.phase==='OFFENSE_ROLL'&&!!b.pendingOffenseCard&&(b.pendingNeededRoll??7)<=6&&PU.getTargetRelZone(b.pendingOffenseCard.typeId,PU.toRelZone(b.discZone,b.attacker))===3;
const rollMs=b=>isGoalAttempt(b)?GOAL_MS:ROLL_MS;
const viewOf=(st,me)=>PU.sanitizeStateForPlayer(st,me);
const clearT=g=>{if(!g)return;[g.botT,g.rollT,g.verT,g.landT,g.goalT,g.connT,g.apprT].forEach(clearTimeout)};

function newGame(mode,fmt,ids,o={}){
  clearT(G);clearTT();
  const lim=LIM, st=o.st||PU.createInitialGameState({scoreLimit:lim});
  const first=PU.getActingPlayer(st);
  G={mode,lim,fmt,series:fmt==='bo3'?{wins:o.wins?o.wins.slice():[0,0],n:o.game||1}:null,counted:false,st,me:mode==='local'&&first!==null?first:0,teams:ids.map(team),role:o.role||'solo',hot:mode==='local',roll:null,verdict:null,landed:null,goal:null,after:null,approach:null,afterApproach:null,hold:false,err:null,lastMs:0,connShow:false};
  G.latest=viewOf(st,G.me);G.shown=G.latest;G.scoreSeen=G.shown.scores.slice();countGame();
  T={step:null,sel:null,manual:null,moment:null,seen:G.shown.log[0]?.id??0,slotUid:{},dkey:'',muted:false,flying:false,pullPrev:G.shown.phase==='PULL_ROLL'};
  scr='table';O=[];U.dd=null;
  show();scheduleBot();
}
/* serie al meglio delle 3: a fine partita si somma una vittoria, la serie finisce a 2 */
function countGame(){
  if(!G||!G.series||G.counted||G.shown.phase!=='GAME_OVER'||G.shown.winner===null)return;
  G.counted=true;G.series.wins[G.shown.winner]++;
}
const seriesOver=()=>!!G.series&&(G.series.wins[0]>=2||G.series.wins[1]>=2);
function apply(a){
  if(!G)return;
  try{
    const cur=G.st, next=PU.applyAction(cur,a);
    G.lastMs=next.lastRollEvent?.seq!==cur.lastRollEvent?.seq?rollMs(viewOf(cur,G.me))+(cur.phase==='PULL_ROLL'?FLIGHT:0):0;
    G.st=next;G.err=null;
    if(G.mode==='local'){const n=PU.getActingPlayer(next);if(n!==null&&n!==G.me){G.me=n;G.hot=true}}
    G.latest=viewOf(next,G.me);
    reveal();scheduleBot();
  }catch(e){G.err=e instanceof Error?e.message:t('Azione non valida.','Invalid move.');renderTable()}
}
function scheduleBot(){
  if(!G)return; clearTimeout(G.botT);
  if(G.mode==='local')return;
  const st=G.st; if(st.phase==='GAME_OVER')return;
  if(PU.getActingPlayer(st)!==1)return;
  if(G.mode==='online'&&S.offl)return;
  const a=PU.chooseBotAction(st,1); if(!a)return;
  const delay=G.lastMs+(st.phase==='DEFENSE_PLAY'?1000:st.phase==='OFFENSE_ROLL'||st.phase==='PULL_ROLL'?900:1150)+(G.mode==='online'?450:0);
  G.botT=setTimeout(()=>apply(a),delay);
}
/* il dado: testo, punteggio e tavolo aspettano che si fermi (come useDiceReveal) */
function reveal(){
  if(!G)return;
  if(G.hold||G.roll||G.approach||G.latest===G.shown)return;
  const ev=G.latest.lastRollEvent, isNew=!!ev&&ev.seq>(G.shown.lastRollEvent?.seq??0), ms=isNew?rollMs(G.shown):0;
  if(!ev||!ms){if(isGoalStep(G.shown,G.latest)){startApproach(G.latest,false);return}G.shown=G.latest;shownChanged();return}
  G.after=G.latest;G.verdict=null;
  G.roll={event:ev,ms,goal:isGoalAttempt(G.shown),mine:ev.roller===G.shown.myIndex};
  clearTimeout(G.rollT);G.rollT=setTimeout(finishRoll,ms);
  T.dkey='';renderAll();
}
function finishRoll(){
  if(!G||!G.roll)return;
  clearTimeout(G.rollT);
  const r=G.roll;
  if(r.goal){G.verdict=r;clearTimeout(G.verT);G.verT=setTimeout(()=>{if(!G)return;G.verdict=null;T.dkey='';renderAll();goalCheck()},VERDICT)}
  else{G.landed=r;clearTimeout(G.landT);G.landT=setTimeout(()=>{if(!G)return;G.landed=null;T.dkey='';renderTable()},LANDED)}
  G.roll=null;T.dkey='';
  if(isGoalStep(G.shown,G.after)){startApproach(G.after,!!r.goal);return}
  G.shown=G.after;
  shownChanged();reveal();
}
/* dopo una meta il disco si vede entrare in End Zone, poi partono punteggio e festeggiamento */
const isGoalStep=(a,b)=>{const x=a.scores,y=b.scores;return (y[0]===x[0]+1&&y[1]===x[1])||(y[1]===x[1]+1&&y[0]===x[0])};
function startApproach(next,wait){
  G.afterApproach=next;G.approach=wait?'wait':'fly';T.dkey='';clearTimeout(G.apprT);
  if(wait)G.apprT=setTimeout(()=>{if(!G)return;G.approach='fly';T.dkey='';renderAll();G.apprT=setTimeout(endApproach,APPROACH)},VERDICT);
  else G.apprT=setTimeout(endApproach,APPROACH);
  renderAll();
}
function endApproach(){
  if(!G||!G.approach)return;
  G.approach=null;G.shown=G.afterApproach;G.afterApproach=null;T.dkey='';
  shownChanged();reveal();
}
function goalCheck(){
  if(!G||G.verdict||G.goal)return;
  const s=G.shown.scores, b=G.scoreSeen; G.scoreSeen=s.slice();
  const who=s[0]===b[0]+1&&s[1]===b[1]?0:s[1]===b[1]+1&&s[0]===b[0]?1:null;
  if(who===null)return;
  G.goal={scorer:who,before:[b[who],b[1-who]]};done('goal');
  clearTimeout(G.goalT);G.goalT=setTimeout(()=>{if(!G)return;G.goal=null;renderAll()},3600);
  renderAll();
}
function shownChanged(){
  if(!G)return;
  const v=G.shown;
  const id=v.log[0]?.id??0;
  if(id!==T.seen){T.seen=id;const m=PU.describeMoment(v,G.teams);
    if(m){T.moment={...m,id};clearTimeout(T.momT);T.momT=setTimeout(()=>{T.moment=null;T.momKey='';rMoment()},SHOW_MOMENT)}
    else if(v.phase==='DEFENSE_PLAY'&&v.attacker===v.myIndex)T.moment=null;
    T.momKey=''}
  /* COMPORTAMENTO CORRETTO (confermato): se l'avversario annulla il mio lancio con una difesa speciale
     (Travel, Reset, Layout D, Stall out), le due carte restano sul tavolo, la mia in grigio, per lo stesso
     istante che si vede quando sono io a difendere; poi spariscono e tocca a me. Mai sparire subito. */
  const lc=v.lastClash?.seq;
  if(v.phase==='OFFENSE_PLAY'&&PU.getActingPlayer(v)===v.myIndex&&lc!==undefined&&lc!==T.clashSeen){
    T.holdSeq=lc;clearTimeout(T.holdT);done('clash');
    T.holdT=setTimeout(()=>{T.holdSeq=null;if(G&&scr==='table')renderTable()},CLASH_HOLD)}
  T.clashSeen=lc;
  if(v.phase==='GAME_OVER'&&v.winner!==null){countGame();done('win')}
  goalCheck();
  drawSync(v);
  renderAll();
}
function renderAll(){ if(scr==='table'){renderTable();renderOv()}else render() }

/* ======================= TAVOLO ======================= */
const TBG=`<svg class="bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="bgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3dbf8"/><stop offset="1" stop-color="#f3f0fb"/></linearGradient></defs><rect width="100" height="100" fill="url(#bgg)"/><circle cx="12" cy="20" r="26" fill="#d6cbf4" opacity=".7"/><circle cx="92" cy="44" r="30" fill="#f7f4fe" opacity=".9"/><circle cx="70" cy="8" r="14" fill="#c9bbf0" opacity=".6"/><path d="M0 79 Q50 70 100 79 V100 H0 Z" fill="#8a5cf2"/><path d="M0 86 Q50 77 100 86 V100 H0 Z" fill="#6b35dc"/></svg>`;
const ZN={0:{top:80,bottom:100,disc:90},1:{top:47,bottom:80,disc:62},2:{top:16,bottom:47,disc:33},3:{top:0,bottom:16,disc:8}};
const OUT='M9 0 H91 Q94.6 0 94.8 3 L100 96.5 Q100 100 96 100 H4 Q0 100 0 96.5 L5.2 3 Q5.4 0 9 0 Z';
const laneX=y=>19-y*.03;
function mountTable(){
  $('#tt')?.remove();
  const e=document.createElement('div');e.id='tt';e.className='tabletop';
  e.innerHTML=`${TBG}<div class="tt-col" id="tcol"><div class="rh" id="rh"></div>
<div class="tt-fl"><div class="tt-in"><div class="field" id="field"><div id="fsvg"></div><div id="disc" class="disc"></div></div><div id="ghosts"></div><div id="slots"></div><div class="mom" id="mom"></div><div id="actn"></div></div></div>
<section class="hand" id="hand" aria-label="${t('Le tue carte','Your cards')}"></section><div id="selp"></div>
<button type="button" class="tc c-menu" data-a="menu" aria-label="Menu" data-k="menu">${ic('menu')}</button><div class="tc c-top" id="ctop"></div><div class="ser" id="ser" hidden></div><div class="tc c-me" id="cme"></div><div class="tc c-hd" id="chd"></div></div>
<div id="terr"></div><div id="dspot"></div>`;
  $('#phone').insertBefore(e,$('#ov'));
}
const tlogo=tm=>tm.logo?`<img class="tlogo" src="${tm.logo}" alt="">`:`<span class="tlogo" aria-hidden="true" style="background:${tm.colors.primary}">${esc(tm.shortName)}</span>`;
const scoreHTML=(v,i)=>{const tm=G.teams[i];return `${tlogo(tm)}<span class="sco" aria-label="${esc(tm.name)}: ${v.scores[i]}">${v.scores[i]}</span><span style="min-width:0"><span class="tn">${esc(tm.name)}</span><span class="pips" aria-hidden="true">${Array.from({length:v.scoreLimit},(_,k)=>`<i class="${k<v.scores[i]?'on':''}"></i>`).join('')}</span></span>`};
/* le immagini delle carte sono disegnate in canvas: una per carta, riusata a ogni aggiornamento */
const CV=new Map();
const cv=(ctx,item,tm,extra='')=>{const {uid,typeId}=item.card;return `<canvas data-ck="${esc(`${ctx}:${uid||typeId}:${tm.id}`)}" data-cid="${typeId}" data-tm="${tm.id}" ${extra} aria-hidden="true"></canvas>`};
function paintCv(c){ if(!c.clientWidth)return; c.dataset.pw=c.clientWidth+'x'+c.clientHeight; PU.paint(c,c.dataset.cid,team(c.dataset.tm)) }
function mountCv(root){
  $$('canvas[data-ck]',root).forEach(ph=>{
    const key=ph.dataset.ck; let c=CV.get(key);
    if(c&&c!==ph)ph.replaceWith(c);
    else if(!c){CV.set(key,ph);c=ph;if(CV.size>120){for(const [k,x] of CV){if(!x.isConnected)CV.delete(k);if(CV.size<=90)break}}}
    requestAnimationFrame(()=>{if(c.isConnected&&c.clientWidth&&c.dataset.pw!==c.clientWidth+'x'+c.clientHeight)paintCv(c)});
  });
}
new ResizeObserver(()=>{$$('canvas[data-ck]').forEach(c=>{c.dataset.pw='';paintCv(c)})}).observe($('#phone'));
function face(v,item,tm,label=true,ctx='c'){
  const lb=PU.getCardLabel(v,item), band=PU.isSapuc(item.card.uid)||lb.useless?'lb-x':item.deck==='offense'?'lb-o':'lb-d';
  return `<span class="nmc"><span>${esc(PU.getCardName(item.card.typeId,item.card.uid))}</span></span>${cv(ctx,item,tm)}${label?`<span class="lab ${band}">${lb.die?ic('dices'):''}${esc(lb.text)}</span>`:''}`;
}
/* pescate: la carta non compare appena si gioca, ma dopo che l'azione si è risolta, volando dal mazzo alla mano */
const DR=v=>{T.dr=T.dr||{};return T.dr[v.myIndex]||(T.dr[v.myIndex]={seen:new Set([...v.myHand.offense,...v.myHand.defense].map(c=>c.uid)),hold:[]})};
function drawSync(v){
  const d=DR(v), now=Date.now(), mine=[['offense',v.myHand.offense],['defense',v.myHand.defense]];
  const held=new Set(d.hold.map(h=>h.uid));
  mine.forEach(([deck,list])=>list.forEach(card=>{
    if(d.seen.has(card.uid)||held.has(card.uid))return;
    d.hold.push({uid:card.uid,deck,item:{deck,card},readyAt:v.pendingOffenseCard?null:now+DRAW_DELAY})}));
  d.hold.forEach(h=>{if(h.readyAt===null&&!v.pendingOffenseCard)h.readyAt=now+DRAW_DELAY});
  const all=new Set(mine.flatMap(([,l])=>l.map(c=>c.uid)));d.hold=d.hold.filter(h=>all.has(h.uid));
  drawPump();
}
function drawPump(){
  clearTimeout(T.dpT);
  if(!G||scr!=='table'||!$('#tt')||(T.fl|0)>0)return;
  const d=DR(G.shown), times=d.hold.filter(h=>h.readyAt!==null).map(h=>h.readyAt);
  if(!times.length)return;
  const wait=Math.min(...times)-Date.now();
  if(wait>0){T.dpT=setTimeout(drawPump,wait);return}
  if(coveredNow()||O.length){T.dpT=setTimeout(drawPump,250);return}
  launchDraws(d.hold.filter(h=>h.readyAt!==null&&h.readyAt<=Date.now()));
}
function launchDraws(items){
  const v=G.shown, d=DR(v), c=tableCtx(), ids=new Set(items.map(i=>i.uid));
  d.hold=d.hold.filter(x=>!ids.has(x.uid));items.forEach(i=>d.seen.add(i.uid));
  const fly=!calm()&&v.phase!=='GAME_OVER'?items.filter(i=>i.deck===c.hand):[];
  T.arr=new Set(fly.map(i=>i.uid));
  renderTable();
  if(fly.length)done('draw');
  if(!fly.length)return;
  const big=fly.length===1, tt=$('#tt'), tr=tt.getBoundingClientRect(), sc=tr.width/tt.offsetWidth||1;
  const loc=r=>({x:(r.left+r.width/2-tr.left)/sc,y:(r.top+r.height/2-tr.top)/sc});
  fly.forEach((it,k)=>{
    const b=$(`[data-u="${it.uid}"]`,$('#hand')), pile=$(`.pile[data-deck="${it.deck}"]`);
    if(!b||!pile){T.arr.delete(it.uid);if(b)b.style.visibility='';return}
    const W=b.offsetWidth, H=b.offsetHeight, pr=pile.getBoundingClientRect(), br=b.getBoundingClientRect();
    const a=loc(pr), z=loc(br), m={x:tr.width/sc/2,y:tr.height/sc*.42};
    const rot=parseFloat((b.style.transform.match(/rotate\((-?[\d.]+)deg\)/)||[])[1]||0);
    const k0=(pr.width/sc)/W, kc=Math.min(1.55,(tr.width/sc*.5)/W);
    const el=document.createElement('div');el.className='drawfly';el.style.cssText=`width:${W}px;height:${H}px`;
    el.innerHTML=`<div class="tcard">${face(v,it.item,G.teams[G.me],true,'f')}</div>`;
    tt.append(el);mountCv(el);
    const P=(p,k,r=0)=>`translate(${p.x-W/2}px,${p.y-H/2}px) scale(${k}) rotate(${r}deg)`;
    T.fl=(T.fl|0)+1;
    /* una sola carta: esce dal mazzo, si ferma al centro a faccia in su (si capisce cosa è), poi va in mano */
    const kf=big
      ?[{transform:P(a,k0),offset:0,easing:EASE},{transform:P(m,kc),offset:.3,easing:'linear'},{transform:P(m,kc),offset:.72,easing:EASE_IO},{transform:P(z,1,rot),offset:1}]
      :[{transform:P(a,k0),offset:0},{transform:P(z,1,rot),offset:1}];
    const an=el.animate(kf,{duration:big?1500:520,delay:big?0:k*140,easing:EASE_IO,fill:'both'});
    let over=false;
    const end=()=>{if(over)return;over=true;el.remove();T.arr?.delete(it.uid);const hh=$('#hand'),bb=hh&&$(`[data-u="${it.uid}"]`,hh);if(bb)bb.style.visibility='';T.fl=Math.max(0,(T.fl|0)-1);if(!T.fl)drawPump()};
    an.onfinish=end;setTimeout(end,3200);
  });
}
function tableCtx(){
  const v=G.shown, me=v.myIndex, rival=1-me, attacking=v.attacker===me, acting=PU.getActingPlayer(v);
  const step=`${v.phase}|${me}|${v.log[0]?.id??0}`;
  if(step!==T.step){T.step=step;T.sel=null;T.manual=null}
  const hand=T.manual??(attacking?'offense':'defense');
  const held=new Set(DR(v).hold.map(h=>h.uid));
  const cards=v.myHand[hand].filter(card=>!held.has(card.uid)).map(card=>({deck:hand,card}));
  const selected=G.approach?null:cards.find(x=>x.card.uid===T.sel)||null;
  const pending=v.pendingOffenseCard, myAttack=v.phase==='OFFENSE_PLAY'&&acting===me&&!(T.holdSeq!=null&&T.holdSeq===v.lastClash?.seq), resolved=pending||myAttack||v.phase.startsWith('PULL')?null:v.lastClash, thrower=resolved?.attacker??v.attacker;
  const offenseCard=pending?{deck:'offense',card:pending}:resolved?{deck:'offense',card:{uid:resolved.offenseUid??'',typeId:resolved.offenseCard}}:null;
  const defenseCard=pending?(v.pendingDefenseCard&&{deck:'defense',card:v.pendingDefenseCard}):resolved?.defenseCard?{deck:'defense',card:{uid:resolved.defenseUid??'',typeId:resolved.defenseCard}}:null;
  const stopped=resolved?.outcome==='turnover'||resolved?.outcome==='cancelled';
  const aimed=pending??(v.phase==='OFFENSE_PLAY'&&attacking&&selected?.deck==='offense'?selected.card:null);
  const target=aimed?PU.fromRelZone(PU.getTargetRelZone(aimed.typeId,PU.toRelZone(v.discZone,v.attacker)),v.attacker):null;
  return {v,me,rival,attacking,acting,hand,cards,selected,pending,myAttack,resolved,thrower,offenseCard,defenseCard,stopped,target,rolling:G.roll};
}
function renderTable(){
  if(scr!=='table'||!G)return;
  if(!$('#tt'))mountTable();
  const c=tableCtx(), {v,me,rival,acting}=c, tm=G.teams, over=v.phase==='GAME_OVER'&&v.winner!==null;
  const last=v.lastResolution, threat=c.pending&&v.phase==='DEFENSE_PLAY'?PU.describeThrow(v,c.pending.typeId,c.pending.uid):null;
  const headline=threat?threat.title:last?PU.withTeamNames(last.title,tm):null;
  let prompt;
  if(G.approach)prompt=t('Il disco entra in meta...','The disc goes into the end zone...');
  else if(c.rolling)prompt=t('Il dado rotola...','Rolling...');
  else if(acting!==me)prompt=acting===null?'':t(`Tocca a ${tm[acting].name}`,`${tm[acting].name}’s turn`);
  else if(v.phase==='OFFENSE_PLAY')prompt=v.trapped?t('Sei in Trap: gioca un Buco','Trapped: play a Break'):t('Attacca: scegli una carta','Attack: pick a card');
  else if(v.phase==='DEFENSE_PLAY')prompt=v.isFreeThrowClash?t('Free Throw: Layout D, Travel o passa','Free Throw: Layout D, Travel or pass'):t('Difendi: scegli una carta','Defend: pick a card');
  else if(v.phase==='PULL_6_CHOICE')prompt=t('Pull perfetto!','Perfect pull!');
  else prompt=t('Tocca a te: tira il dado','Your turn: roll the die');
  const choosingPull=v.phase==='PULL_6_CHOICE'&&acting===me&&!c.rolling;
  if(choosingPull&&!T.pullArm){T.pullArm=1;T.pullT=setTimeout(()=>{T.pullOpen=true;if(G)renderOv()},FLIGHT+200)}
  if(!choosingPull&&T.pullArm){T.pullArm=0;clearTimeout(T.pullT);T.pullOpen=false}
  const ok=it=>it.deck==='offense'?PU.isOffenseCardPlayable(it.card.typeId,v.trapped):PU.isDefenseCardPlayable(it.card.typeId,v.isFreeThrowClash);
  const myTurnToPlay=acting===me&&((v.phase==='OFFENSE_PLAY'&&c.hand==='offense')||(v.phase==='DEFENSE_PLAY'&&c.hand==='defense'));
  const myThrow=c.selected?.deck==='offense'&&myTurnToPlay?PU.describeThrow(v,c.selected.card.typeId,c.selected.card.uid):null;
  const canPlay=c.selected!==null&&!c.rolling&&!G.approach&&PU.getPlayAction(v,c.selected)!==null;
  const rivalCards=c.attacking?v.opponentDefenseCount:v.opponentOffenseCount;

  $('#rh').setAttribute('role','img');$('#rh').setAttribute('aria-label',t(`${tm[rival].name} ha ${rivalCards} carte`,`${tm[rival].name} has ${rivalCards} cards`));
  $('#rh').innerHTML=Array.from({length:rivalCards},(_,i)=>{const at=i-(rivalCards-1)/2;return `<span class="tback" style="transform:translateX(calc(${at*26-30}*var(--u))) translateY(calc(${-Math.abs(at)*1.5}*var(--u))) rotate(${-at*6.5}deg)"></span>`}).join('');
  $('#ser').innerHTML=G.series?`${ic('trophy')}<span>${t(`Partita ${G.series.n} di 3`,`Match ${G.series.n} of 3`)}</span><b>${G.series.wins[me]}-${G.series.wins[rival]}</b>`:'';$('#ser').hidden=!G.series;
  setHtml($('#ctop'),scoreHTML(v,rival));setHtml($('#cme'),scoreHTML(v,me));
  const scKey=v.scores.join('-');
  if(T.scSeen!==undefined&&T.scSeen!==scKey)T.bump=v.scores.map((n,i)=>n>(T.scPrev?.[i]??n));
  T.scSeen=scKey;T.scPrev=v.scores.slice();
  /* il punto si vede crescere, ma solo quando il festeggiamento ha liberato il tavolo */
  if(T.bump&&!G.goal&&!G.verdict&&!G.approach){
    if(!calm())[[rival,'#ctop'],[me,'#cme']].forEach(([i,sel])=>{if(!T.bump[i])return;const el=$(sel);
      $('.sco',el)?.animate([{transform:'scale(1)',color:'inherit'},{transform:'scale(1.7)',color:'#ffc53d',offset:.35},{transform:'scale(1)',color:'inherit'}],{duration:700,easing:EASE});
      $$('.pips i.on',el).pop()?.animate([{transform:'scale(0)'},{transform:'scale(1.6)',offset:.5},{transform:'scale(1)'}],{duration:600,easing:EASE})});
    T.bump=null}
  $('#chd').innerHTML=['offense','defense'].map(id=>`<button type="button" class="${id==='offense'?'o':'d'}" aria-pressed="${c.hand===id}" data-a="hand" data-v="${id}" data-k="h-${id}">${id==='offense'?t('Attacco','Offense'):t('Difesa','Defense')} (${v.myHand[id].length-DR(v).hold.filter(h=>h.deck===id).length})</button>`).join('');
  rField(c);
  const slot=side=>{
    const owner=side==='mine'?me:rival, deck=owner===(c.offenseCard?c.thrower:v.attacker)?'offense':'defense', item=deck==='offense'?c.offenseCard:c.defenseCard;
    const beaten=item&&deck==='offense'&&c.stopped, top=side==='rival'?'4.5%':'51.5%';
    if(!item){T.slotUid[side]=null;return `<div class="slot" data-side="${side}" style="top:${top}"><div class="empty ${c.myAttack&&side==='mine'?'myturn':''}">${deck==='offense'?t('Carta attacco','Offense card'):t('Carta difesa','Defense card')}</div></div>`}
    const key=item.card.uid||item.card.typeId, fr=T.slotUid[side]!==key; T.slotUid[side]=key;
    const nm=PU.getCardName(item.card.typeId,item.card.uid);
    return `<div class="slot ${fr?'enter':''}" data-side="${side}" data-key="${esc(key)}" style="top:${top};--from:${side==='mine'?120:-120}px"><button type="button" class="tcard ${beaten?'beaten':''}" data-a="zoom" data-side="${side}" data-k="z-${side}" aria-label="${esc(t(`Ingrandisci ${nm}`,`Enlarge ${nm}`))}">${face(v,item,tm[owner],false)}</button></div>`;
  };
  const pile=(deck,top)=>{const n=deck==='offense'?v.offenseDeckCount:v.defenseDeckCount,nm=deck==='offense'?t('Attacco','Offense'):t('Difesa','Defense');return `<button type="button" class="pile" data-deck="${deck}" style="top:${top}" data-a="discards" data-k="p-${deck}" aria-label="${esc(t(`Mazzo ${nm}: ${n} carte. Vedi le carte giocate`,`${nm} deck: ${n} cards. See the cards played`))}"><span class="a"></span><span class="b"></span><span class="tback" style="position:absolute;inset:0"></span><span class="n">${nm} ${n}</span></button>`};
  const oldSlots=$$('#slots .slot[data-key]');
  $('#slots').innerHTML=slot('rival')+slot('mine')+pile('offense','11%')+pile('defense','66%')+(v.lastRollEvent&&!c.rolling&&!over?`<span class="fdie" role="img" aria-label="${t(`Ultimo dado: ${v.lastRollEvent.value}`,`Last roll: ${v.lastRollEvent.value}`)}">${Array.from({length:9},(_,i)=>`<i class="${PIPS[v.lastRollEvent.value]?.includes(i)?'on':''}"></i>`).join('')}</span>`:'');
  mountCv($('#slots'));
  /* le carte che lasciano il tavolo non spariscono: sfumano verso chi le ha giocate (la carta dipinta è già nel nodo vecchio) */
  if(!calm())oldSlots.forEach(old=>{
    const nw=$(`#slots .slot[data-side="${old.dataset.side}"]`);
    if(nw&&nw.dataset.key===old.dataset.key)return;
    const g=$('#ghosts'),card=old.firstElementChild;if(!g||!card)return;
    g.append(old);
    const dy=old.dataset.side==='mine'?26:-26,a=card.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateY(${dy}px) scale(.94)`}],{duration:260,easing:EASE,fill:'forwards'});
    a.onfinish=()=>old.remove();setTimeout(()=>old.remove(),600)});
  rMoment();
  const ser=G.series, sOver=seriesOver(), wn=over?tm[v.winner].name:'';
  const serLine=ser?`<p class="srs">${t('Serie','Series')} ${ser.wins[me]} - ${ser.wins[rival]}</p>`:'';
  $('#actn').innerHTML=over?`<section class="over" aria-live="polite">${ic('trophy')}<h2>${esc(ser&&!sOver?t(`${wn} vince la partita ${ser.n}!`,`${wn} wins match ${ser.n}!`):sOver?t(`${wn} vince la serie!`,`${wn} wins the series!`):t(`${wn} vince la partita!`,`${wn} wins the match!`))}</h2><p class="sc">${v.scores[me]} - ${v.scores[rival]}</p>${serLine}<div class="bt"><button type="button" class="tbtn g" data-a="toLobby">${t('Torna alla lobby','Back to lobby')}</button>${ser&&!sOver?`<button type="button" class="tbtn" data-a="nextGame" data-k="ng">${t(`Partita ${ser.n+1}`,`Match ${ser.n+1}`)}</button>`:`<button type="button" class="tbtn" data-a="rematch">${ser?t('Nuova serie','New series'):t('Rivincita','Rematch')}</button>`}</div></section>`
   :`<section class="acts2" aria-label="${t('Azioni','Actions')}" aria-live="polite"><div class="bub">${headline?`<p class="a">${esc(headline)}</p>`:''}${threat?`<p class="b">${esc(threat.needs)}</p>`:''}${prompt?`<p class="c">${esc(prompt)}</p>`:''}</div>
   ${acting===me&&v.phase==='DEFENSE_PLAY'&&v.isFreeThrowClash&&!c.rolling?`<button type="button" class="tbtn" data-a="passFT" data-k="pft">${t('Passa','Pass')}</button>`:''}
   ${choosingPull&&!T.pullOpen?`<button type="button" class="tbtn" data-a="pullOpen" data-k="po">${t('Scegli: Trap o Ricezione','Choose: Trap or Catch test')}</button>`:''}</section>`;
  rHand(c,ok,myTurnToPlay);
  $('#selp').innerHTML=c.selected?`<div role="status" class="sel">${myThrow?`<p class="h">${esc(myThrow.title)}</p><p class="n">${esc(myThrow.needs)}</p>${myThrow.miss?`<p class="m">${esc(myThrow.miss)}</p>`:''}${!canPlay?`<p class="w">${esc(PU.describePlay(v,c.selected))}</p>`:''}`:`<p class="n">${esc(PU.describeCard(c.selected))}</p><p class="y">${esc(PU.describePlay(v,c.selected))}</p>`}${canPlay?`<button type="button" class="tbtn" data-a="play" data-k="play">${t('Gioca','Play')} ${esc(PU.getCardName(c.selected.card.typeId,c.selected.card.uid))}</button>`:''}</div>`:'';
  $('#terr').innerHTML=G.err&&!(G.mode==='online'&&S.offl)?`<div role="alert" class="tt-err">${esc(G.err)}<button type="button" data-a="errx" aria-label="${t('Chiudi avviso','Close notice')}">${ic('x')}</button></div>`:'';
  $('#mom').style.visibility=c.selected||coveredNow()?'hidden':'';
  rDice(c);
  restoreFocus();
  mountCv($('#tt'));startDice($('#tt'));
}
const coveredNow=()=>!!(G&&(G.verdict||G.goal||G.approach||(G.mode==='local'&&G.hot)));
function rMoment(){
  const el=$('#mom'); if(!el)return;
  const key=T.moment?T.moment.id:'';
  if(T.momKey===key)return; T.momKey=key;
  el.innerHTML=T.moment?`<div class="m ${T.moment.good?'good':'bad'}" role="status"><p>${esc(T.moment.title)}</p><p>${esc(T.moment.effect)}</p><p>${esc(T.moment.reason)}</p></div>`:'';
}
function rHand(c,ok,myTurn){
  const h=$('#hand'), v=c.v, key=c.cards.map(x=>x.card.uid).join()+'|'+c.hand+'|'+G.me+PU.getLang();
  const style=(it,i)=>{const at=i-(c.cards.length-1)/2,sel=it.card.uid===T.sel,spread=Math.min(1,4/Math.max(1,c.cards.length-1));return `z-index:${sel?9:i};transform:translateX(calc(-50% + ${at*spread}*(var(--wide) - 114*var(--u))/4)) translateY(calc(${sel?-16:Math.abs(at)**2*1.5}*var(--u))) rotate(${sel?0:at*4}deg)${T.arr?.has(it.card.uid)?';visibility:hidden':''}`};
  if(T.handKey!==key){
    T.handKey=key;
    const before={};$$('.tcard',h).forEach(b=>{before[b.dataset.u]=getComputedStyle(b).transform});
    h.innerHTML=c.cards.map((it,i)=>{const {uid,typeId}=it.card,dim=myTurn&&!ok(it);return `<button type="button" class="tcard" data-u="${uid}" data-a="card" data-k="c-${uid}" aria-pressed="${uid===T.sel}" aria-label="${esc(PU.getCardName(typeId,uid))}" style="${style(it,i)}">${face(v,it,G.teams[G.me])}${dim&&uid!==T.sel?'<span class="dim"></span>':''}</button>`}).join('');
    mountCv(h);
    /* chi resta nella mano scivola al nuovo posto, chi arriva (pescata, mano nuova) entra dal basso */
    if(!calm())$$('.tcard',h).forEach((b,i)=>{const o=before[b.dataset.u];
      if(o&&o!=='none'){const n=getComputedStyle(b).transform;if(n!==o)b.animate([{transform:o},{transform:n}],{duration:280,easing:EASE})}
      else if(!T.arr?.has(b.dataset.u))b.animate([{opacity:0,translate:'0 40px',scale:.9},{opacity:1,translate:'0 0',scale:1}],{duration:340,delay:i*35,easing:EASE,fill:'backwards'})});
  }else{
    c.cards.forEach((it,i)=>{const b=$(`[data-u="${it.card.uid}"]`,h);if(!b)return;const sel=it.card.uid===T.sel,dim=myTurn&&!ok(it);b.setAttribute('aria-pressed',sel);b.style.cssText=style(it,i);$('.dim',b)?.remove();if(dim&&!sel)b.insertAdjacentHTML('beforeend','<span class="dim"></span>');
      const lab=$('.lab',b);if(lab){const lb=PU.getCardLabel(v,it);lab.className='lab '+(PU.isSapuc(it.card.uid)||lb.useless?'lb-x':it.deck==='offense'?'lb-o':'lb-d');lab.innerHTML=(lb.die?ic('dices'):'')+esc(lb.text)}});
  }
}
/* campo: parte fissa in SVG, disco separato così si muove con una transizione */
const discHTML=tm=>`<span class="d" style="border:calc(4*var(--u)) solid ${tm.colors.primary}"><span style="background:${tm.colors.primary}26;color:${tm.colors.primary};box-shadow:0 0 0 calc(3*var(--u)) #fff,0 0 0 calc(4*var(--u)) ${tm.colors.primary}44">${esc(tm.shortName.slice(0,4))}</span></span>`;
function rField(c){
  const v=G.approach==='fly'?{...c.v,discZone:PU.fromRelZone(3,c.v.attacker),trapped:false,freeThrowActive:false,isFreeThrowClash:false}:c.v, me=c.me, pulling=v.phase==='PULL_ROLL', mineToScore=v.attacker===me, goal=mineToScore?3:0, zone=pulling?goal:PU.toRelZone(v.discZone,me), trapped=v.trapped&&!pulling;
  const other=v.attacker===0?1:0;
  if(T.pullPrev&&!pulling){T.flying=true;T.flyFrom=ZN[goal].disc;T.flyNew=true;clearTimeout(T.flyT);T.flyT=setTimeout(()=>{T.flying=false;if(G&&scr==='table')rField(tableCtx())},FLIGHT)}
  T.pullPrev=pulling;
  const dteam=G.teams[pulling||T.flying?other:v.attacker], y=ZN[zone].disc, x=trapped?7:laneX(y);
  const tr=c.target===null||G.approach?null:PU.toRelZone(c.target,me), aim=tr===null?null:ZN[tr].disc, up=aim!==null&&aim<y;
  const key=[goal,trapped,tr,aim!==null&&aim!==y?`${y}-${aim}`:'',mineToScore,zone===0||zone===3?'e':zone===1?'m':'o',G.teams[v.attacker].id,PU.getLang()].join('|');
  const f=$('#field'); f.setAttribute('role','img');
  f.setAttribute('aria-label',t(`Campo: disco a ${G.teams[v.attacker].name}, ${zone===0||zone===3?'in una End Zone':zone===1?'nella tua metà':'nella metà avversaria'}`,`Field: ${G.teams[v.attacker].name} with the disc, ${zone===0||zone===3?'in an end zone':zone===1?'in your half':'in the opponent’s half'}`));
  if(T.fkey!==key){
    T.fkey=key;
    $('#fsvg').innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="pitch"><path d="${OUT}"/></clipPath></defs><g clip-path="url(#pitch)"><rect width="100" height="100" fill="#3fbf8c"/>${[21,31,41.5,52,63,74].map((tp,i)=>`<rect y="${tp}" width="100" height="${5+i*.3}" fill="#37b282"/>`).join('')}<rect width="100" height="16" fill="#5a2fc2"/><rect y="80" width="100" height="20" fill="#ff7f5c"/><ellipse cx="50" cy="48" rx="28.5" ry="24" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3" vector-effect="non-scaling-stroke"/>${tr!==null?`<rect y="${ZN[tr].top}" width="100" height="${ZN[tr].bottom-ZN[tr].top}" fill="#ffc53d" fill-opacity=".4"/>`:''}<path d="M0 16 H100 M0 80 H100" stroke="#fff" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="M0 47 H100" stroke="#fff" stroke-opacity=".75" stroke-width="3" stroke-dasharray="9 6" vector-effect="non-scaling-stroke"/><path d="M${laneX(6)} 6 L${laneX(95)} 95" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-dasharray="0.1 8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>${trapped?`<path d="M5 0 L0 100" stroke="#f0506e" stroke-width="26" stroke-opacity=".75" vector-effect="non-scaling-stroke"/>`:''}</g><path d="${OUT}" fill="none" stroke="#fff" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="${goal===3?'M6.6 14.8 L7 1.6 H93 L93.4 14.8 Z':'M1.8 81.4 H98.2 L98.6 98.8 H1.4 Z'}" fill="none" stroke="#ffc53d" stroke-width="4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${aim!==null&&aim!==y?`<path class="aim" d="M${x} ${y} L${laneX(aim)} ${aim} M${laneX(aim)-5} ${aim+(up?4:-4)} L${laneX(aim)} ${aim} L${laneX(aim)+5} ${aim+(up?4:-4)}" fill="none" stroke="#ffc53d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`:''}</svg>
<span class="flab" style="background:#ffc53d;color:#2c2140;${goal===3?'left:8.5%;top:2.5%':'left:3%;bottom:2.5%'}">${t('Meta','Goal')}</span><span class="flab" style="background:rgba(44,33,64,.78);color:#fff;left:7%;top:18%">${mineToScore?t('Metà difesa','Defense half'):t('Metà attacco','Offense half')}</span><span class="flab" style="background:rgba(44,33,64,.78);color:#fff;left:4%;bottom:22%">${mineToScore?t('Metà attacco','Offense half'):t('Metà difesa','Defense half')}</span>`;
  }
  const d=$('#disc');
  if(!T.flying)$$('.pullfly,.shadowpull',f).forEach(e=>e.remove());
  if(T.flying){
    T.discSkip=true;
    d.style.visibility='hidden';
    if(T.flyNew){T.flyNew=false;const from=T.flyFrom,s=laneX(from),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,dur=FLIGHT-250;
      const sh=document.createElement('span');sh.className='shadowpull';const fl=document.createElement('div');fl.className='pullfly';fl.innerHTML=`<div>${discHTML(dteam)}</div>`;
      f.append(sh,fl);const mid=(from+y)/2;
      sh.animate([{left:s+'%',top:from+'%'},{left:x+'%',top:y+'%'}],{duration:dur,easing:'linear',fill:'forwards'});
      fl.animate([{left:s+'%',top:from+'%'},{left:(calm?s:50)+'%',top:mid+'%'},{left:x+'%',top:y+'%'}],{duration:dur,easing:'ease-in-out',fill:'forwards'});
      if(!calm)fl.firstChild.animate([{transform:'scale(1) rotate(0)'},{transform:'scale(2) rotate(360deg)'},{transform:'scale(1) rotate(720deg)'}],{duration:dur,easing:'linear',fill:'forwards'});
      done('roll');}
  }else{
    d.style.visibility='';
    /* il disco viaggia da un punto all'altro (transform, partendo da dove si trova adesso) */
    const pos=x+'|'+y, from=T.discPos!==undefined&&T.discPos!==pos&&!T.discSkip&&!calm()?d.getBoundingClientRect():null;
    T.discAnim?.cancel();
    d.style.left=x+'%';d.style.top=y+'%';T.discSkip=false;T.discPos=pos;
    if(from){const to=d.getBoundingClientRect(),dx=from.left-to.left,dy=from.top-to.top;
      if(Math.abs(dx)+Math.abs(dy)>3)T.discAnim=d.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration:620,easing:EASE_IO})}
    const dh=`<div class="p">${discHTML(dteam)}${(trapped||v.freeThrowActive||v.isFreeThrowClash)&&!pulling?`<span class="tag ${trapped?'tr':'ft'}">${trapped?t('Trap: solo Buco','Trap: Break only'):'Free Throw'}</span>`:''}</div>`;
    if(setHtml(d,dh)&&T.discTeam!==undefined&&T.discTeam!==dteam.id&&!calm())d.firstElementChild.animate([{scale:1},{scale:1.35},{scale:1}],{duration:380,easing:EASE});
    T.discTeam=dteam.id;
  }
  /* meta: l'End Zone dove entra il disco si accende */
  let zf=$('#zflash',f);
  if(G.approach==='fly'&&!calm()){if(!zf){zf=document.createElement('div');zf.id='zflash';zf.className='zflash';zf.style.cssText=goal===3?'top:0;height:16%':'top:80%;height:20%';f.insertBefore(zf,$('#disc'))}}
  else if(zf)zf.remove();
}

/* il dado in basso (o in alto quando tira l'avversario) */
const needs=n=>n===6?t('Serve 6','You need a 6'):t(`Serve ${n} o più`,`You need ${n} or more`);
const goalOfRoll=v=>v.phase==='PULL_ROLL'?t('Lancia il Pull','Throw the pull'):v.phase==='PULL_6_CATCH_ROLL'?needs(3):(v.pendingNeededRoll??0)>6?t('Dove cade il disco?','Where does the disc land?'):needs(v.pendingNeededRoll??0);
function rollAction(v){const p=v.myIndex;if(PU.getActingPlayer(v)!==p)return null;return {PULL_ROLL:{type:'ROLL_PULL',player:p},PULL_6_CATCH_ROLL:{type:'ROLL_PULL_CATCH',player:p},OFFENSE_ROLL:{type:'ROLL_OFFENSE_THROW',player:p}}[v.phase]||null}
function rDice(c){
  const v=c.v;
  const wk=v.phase+(v.log[0]?.id??0); if(T.wk!==wk){T.wk=wk;T.late=false;T.touched=false;clearTimeout(T.nudgeT)}
  const cur=G.roll||G.landed, landed=!G.roll&&!!G.landed, gone=landed&&!cur.mine;
  const roll=cur&&!cur.goal&&!gone?cur:null;
  const act=G.roll||G.approach?null:rollAction(v);
  const hidden=coveredNow()||(G.mode==='online'&&S.offl)||O.some(o=>o.k==='menu');
  let key='';
  if(!(hidden||(!roll&&!act)))key=roll?`r${roll.event.seq}${landed?'L':'R'}`:`w${wk}${T.late?'l':''}${T.touched?'t':''}`;
  const el=$('#dspot');
  const hk=roll?(landed?null:roll.event.kind):PU.waitingRollKind(v.phase), hintP=hk?`<p class="dhint">${esc(PU.rollHint(hk))}</p>`:'';
  if(!key){clearTimeout(T.nudgeT);el.innerHTML='';T.dkey='';return}
  if(key===T.dkey)return; T.dkey=key; clearTimeout(T.nudgeT);
  const ek=roll?`r${roll.event.seq}`:`w${wk}`, enter=T.dEnter!==ek; T.dEnter=ek;
  if(roll){
    const ev=roll.event, s=ev.success, hl=!landed||s===undefined?'neutral':s?'success':'fail', mine=roll.mine;
    el.innerHTML=`<div class="dspot ${mine?'mine':'opp'}">${mine?hintP:''}<div class="dbox ${hl==='success'?'ok':hl==='fail'?'ko':''}" data-roll="${mine?'mine':'opponent'}"><div ${landed?'':`class="dbounce" style="--ms:${roll.ms}ms"`}>${dieSVG(ev.value,72,hl,landed?0:roll.ms)}</div><span class="tx"><span class="t1">${esc(G.teams[ev.roller].name)}</span><span class="t2">${landed?ev.value:ev.needed&&ev.needed<=6?(ev.needed===6?t('Serve 6','Needs a 6'):t(`Serve ${ev.needed} o più`,`Needs ${ev.needed} or more`)):ev.kind==='pull'?'Pull':t('Il dado rotola','Rolling')}</span></span></div>${mine?'':hintP}</div>`;
  }else{
    const nudging=T.late&&!T.touched;
    el.innerHTML=`<div class="dspot mine">${hintP}<button type="button" class="dbox ask ${nudging?'pulse':''}" data-a="roll" data-k="die" ${T.touched?'disabled':''}><span class="${nudging?'nudge':''}" style="display:block">${dieSVG(5,72,'neutral',0,true)}</span><span class="tx"><span class="t1">${esc(goalOfRoll(v))}</span><span class="t2">${t('Tocca il dado!','Tap the die!')}</span></span></button></div>`;
    if(!T.late&&!T.touched)T.nudgeT=setTimeout(()=>{if(!G)return;T.late=true;T.dkey='';rDice(tableCtx())},4000);
  }
  startDice(el);
  if(enter&&!calm())el.firstElementChild?.animate([{opacity:0,transform:'translateY(14px) scale(.96)'},{opacity:1,transform:'none'}],{duration:240,easing:EASE});
}

/* ======================= FINESTRE ======================= */
const dlg=(title,body,o={})=>`<div class="bk" data-a="bk"><div class="dlg ${o.wide?'wide':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2>${body}</div></div>`;
const sheet=(title,body,cl)=>`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="sh"><h3>${esc(title)}</h3><button type="button" data-a="close" aria-label="${esc(cl)}">${ic('x')}</button></div><div class="sb">${body}</div></div>`;
const LOGT={pull:{it:'Pull',en:'Pull'},throw:{it:'Lancio',en:'Throw'},defense:{it:'Difesa',en:'Defense'},roll:{it:'Dado',en:'Die'},turnover:{it:'Turnover',en:'Turnover'},score:{it:'Meta',en:'Goal'},rule:{it:'Regola',en:'Rule'}};
function ovHTML(o){
  const v=G?.shown, tm=G?.teams;
  switch(o.k){
  case 'rules':{const r=D.rules[PU.getLang()];return sheet(r.title,`<div class="rules">${r.body}</div>`,t('Chiudi regolamento','Close rules'))}
  case 'leave':return dlg(t('Vuoi uscire?','Leave the match?'),`<p class="tx">${G?.series?t('La serie in corso andrà persa.','The current series will be lost.'):t('La partita in corso andrà persa.','The current match will be lost.')}</p><div class="bt"><button type="button" class="p2" data-a="leaveYes">${t('Esci','Leave')}</button><button type="button" class="p1" data-a="close" data-k="stay">${t('Resta','Stay')}</button></div>`);
  case 'menu':return dlg('Pocket Ultimate',`<div class="menu">${[['rules',t('Regolamento','Rules'),'book-open'],['log',t('Cronologia','Match log'),'history'],['mute',T.muted?t('Attiva i suoni','Sound on'):t('Disattiva i suoni','Sound off'),T.muted?'volume-x':'volume-2'],['lang2',PU.getLang()==='it'?'English':'Italiano','languages'],['leave',t('Esci dalla partita','Leave match'),'log-out']].map(([a,l,i])=>`<button type="button" data-a="m-${a}">${ic(i)}${l}</button>`).join('')}</div><div class="bt"><button type="button" class="p1" data-a="close" data-k="back">${t('Torna al gioco','Back to the game')}</button></div>`);
  case 'log':return sheet(t('Cronologia partita','Match log'),v.log.length?v.log.map(e=>`<div class="lg"><div class="t"><i class="k-${e.type}">${esc(PU.pick(LOGT[e.type]))}</i><span>${t('Punto','Point')} ${e.pointNumber}</span></div><p>${esc(PU.withTeamNames(e.text,tm))}</p></div>`).join(''):`<p class="muted">${t('Nessuna azione registrata.','Nothing yet.')}</p>`,t('Chiudi cronologia','Close match log'));
  case 'discards':{const lst=(arr,deck,i)=>arr.length?`<ul>${[...arr].reverse().map((cd,k)=>`<li><span>${cv('d'+deck+k,{deck,card:cd},tm[i])}${esc(PU.getCardName(cd.typeId,cd.uid))}</span><em>${esc(deck==='offense'?PU.describeOffenseShort(cd.typeId):PU.describeDefenseShort(cd.typeId))}</em></li>`).join('')}</ul>`:`<p class="muted">${deck==='offense'?t('Nessuna carta attacco scartata finora.','No offense cards discarded yet.'):t('Nessuna carta difesa scartata finora.','No defense cards discarded yet.')}</p>`;
    return sheet(t('Carte già giocate (Scarti)','Cards already played (discards)'),`<p class="muted" style="margin:0 0 8px">${t(`In ordine dalla più recente · Mazzi rimasti: ${v.offenseDeckCount} Attacco / ${v.defenseDeckCount} Difesa`,`Most recent first · Left in the decks: ${v.offenseDeckCount} offense / ${v.defenseDeckCount} defense`)}</p><div class="dc"><div class="o"><h4><span>${t('Scarti Attacco','Offense discards')} (${v.offenseDiscard.length})</span><span>${t('Nel mazzo:','In the deck:')} ${v.offenseDeckCount}</span></h4>${lst(v.offenseDiscard,'offense',0)}</div><div class="d"><h4><span>${t('Scarti Difesa','Defense discards')} (${v.defenseDiscard.length})</span><span>${t('Nel mazzo:','In the deck:')} ${v.defenseDeckCount}</span></h4>${lst(v.defenseDiscard,'defense',1)}</div></div>`,t('Chiudi carte giocate','Close played cards'))}
  case 'zoomc':{const nm=PU.getCardName(o.item.card.typeId,o.item.card.uid), r=v.lastClash&&!v.pendingOffenseCard?v.lastClash:null, last=v.lastResolution;
    return dlg(nm,`<div style="margin-top:12px;aspect-ratio:4/3;width:100%;border-radius:12px;overflow:hidden;background:#e2e8f0">${cv('z',o.item,o.team,'style="width:100%;height:100%;display:block"')}</div>${r?`<p class="tx" style="font-size:14px">${esc(PU.pick(r.badge))}${last?` · ${esc(PU.withTeamNames(last.detail,tm))}`:''}</p>`:''}<div class="bt"><button type="button" class="p1" data-a="close" data-k="cl">${t('Chiudi','Close')}</button></div>`)}
  case 'pull':{const opp=tm[v.attacker].name, brk=v.myHand.offense.filter(c=>PU.OFFENSE_CARDS[c.typeId].isBreakMark).length;
    const li=(w,b,g)=>`<li class="${g?'g':''}"><strong>${w}</strong>${b}</li>`;
    return dlg(t('Pull perfetto: è uscito 6!','Perfect pull: you rolled a 6!'),`<p class="tx" style="font-size:14px;margin-top:8px">${t(`Decidi tu come parte ${opp}:`,`You decide how ${opp} starts:`)}</p><div class="ps"><section><div class="hh"><h3>Trap</h3><button type="button" data-a="pull" data-v="TRAP_IN_ENDZONE" data-k="trap">${t('Scelgo Trap','Choose Trap')}</button></div><p class="sm">${t('Li blocchi: possono giocare solo una carta Buco.','You trap them: they can only play a Break card.')}</p><ul>${li(t('Se hanno un Buco','If they have a Break'),t('Lo giocano dalla loro End Zone, ma è un lancio difficile.','They play it from their end zone, but it’s a hard throw.'))}${li(t('Se non ce l’hanno','If they don’t'),brk>0?t('Il disco è tuo, a un passo dalla meta! Anche tu dovrai giocare un Buco: ce l’hai.','You get the disc, one step from the goal! You’ll have to play a Break too: you have one.'):t('Servirebbe un Buco anche a te, ma non ce l’hai: il disco torna a loro, senza Trap.','You would need a Break too, but you don’t have one: they get the disc back, with no Trap.'),brk>0)}</ul></section>
<section><div class="hh"><h3>${t('Ricezione','Catch test')}</h3><button type="button" data-a="pull" data-v="DROP_PULL_ROLL">${t('Scelgo Ricezione','Choose Catch test')}</button></div><p class="sm">${t('Devono prendere il disco tirando il dado.','They must roll the die to catch the disc.')}</p><ul>${li(t('Se fanno 1 o 2','If they roll 1 or 2'),t('Il disco cade ed è tuo, a un passo dalla meta! Puoi giocare qualsiasi lancio.','They drop it and it’s yours, one step from the goal! You can play any throw.'),true)}${li(t('Se fanno da 3 a 6','If they roll 3 to 6'),t('Lo prendono e partono dalla loro End Zone, liberi di giocare qualsiasi lancio.','They catch it and start from their end zone, free to play any throw.'))}</ul></section></div><button type="button" class="lk" data-a="pullLook">${t('Prima guardo le mie carte','Let me see my cards first')}</button>`,{wide:true})}
  case 'conn':{const guest=G.role==='guest';
    return dlg(t('Connessione persa','Connection lost'),`<p class="wait">${ic('loader-circle','spin')}${guest?t('Ti ricollego da solo...','Getting you back in...'):t('Aspetto che rientri...','Waiting for them to come back...')}</p><p class="tx">${guest?t('La partita è salva e riprende da dove eravate. Tieni aperta questa pagina.','The match is safe and goes on from where you were. Keep this page open.'):t('La partita è salva. Se il tuo avversario ha chiuso la pagina, rimandagli il link:','The match is safe. If your opponent closed the page, send them the link again:')}</p>${guest?'':`<div class="shr"><button type="button" data-a="chat" data-v="WhatsApp" class="wa sm2">WhatsApp</button><button type="button" data-a="chat" data-v="Telegram" class="tg sm2">Telegram</button></div>`}<div class="bt"><button type="button" class="p2" data-a="leaveAsk">${t('Esci','Leave')}</button>${guest?`<button type="button" class="p1" data-a="retry">${t('Riprova ora','Try now')}</button>`:''}</div>`)}
  }
  return '';
}
function renderOv(){
  const box=$('#ov'); if(!box)return;
  if(!$('#ov-d'))box.innerHTML='<div id="ov-d"></div><div id="ov-cu"></div><div id="ov-g"></div><div id="ov-h"></div>';
  const stack=[...O];
  if(G&&scr==='table'){
    if(T.pullOpen&&G.shown.phase==='PULL_6_CHOICE'&&!O.some(o=>o.k==='pull'))stack.push({k:'pull'});
    if(G.mode==='online'&&S.offl&&G.connShow&&!O.some(o=>o.k==='leave'))stack.push({k:'conn'});
  }
  const d=$('#ov-d'), k=stack.map(o=>o.k+(o.item?.card?.uid||'')).join()+PU.getLang()+(T.muted?'m':'')+(stack.some(o=>['log','discards'].includes(o.k))?(G?.shown?.log[0]?.id||''):'');
  if(d.dataset.k!==k){
    d.dataset.k=k;d.innerHTML=stack.map(ovHTML).join('');mountCv(d);
    if(stack.length&&!focusBack)focusBack=document.activeElement;
    $('[data-k="stay"],[data-k="back"],[data-k="cl"],[data-k="trap"],[role=dialog]',d)?.focus();
    if(!stack.length&&focusBack){try{focusBack.focus()}catch{}focusBack=null}
  }
  $('#app').inert=SPL||(stack.length>0&&scr!=='table');if($('#nav'))$('#nav').inert=stack.length>0||SPL;if($('#tt'))$('#tt').inert=stack.length>0;
  // primo piano del dado per la meta
  const cu=G&&scr==='table'?(G.roll?.goal?G.roll:G.verdict):null, cuk=cu?`${cu.event.seq}${G.roll?'r':'l'}`:'';
  if($('#ov-cu').dataset.k!==cuk){$('#ov-cu').dataset.k=cuk;
    if(!cu)$('#ov-cu').innerHTML='';
    else{const ev=cu.event,need=ev.needed??1,ok=ev.success===true,land=!G.roll,tmn=G.teams[ev.roller];
      $('#ov-cu').innerHTML=`<div class="closeup ${cu.mine?'mine':'opp'} ${land?'landed':''}" ${land?'':'data-a="skipRoll"'}><div aria-live="polite"><p class="a">${esc(tmn.name)}</p><p class="b ${land?ok?'ok':'ko':''}">${land?ok?t('META!','GOAL!'):t('Niente meta!','No goal!'):t('Si gioca la meta!','Going for the goal!')}</p>${land&&!ok&&ev.value===1?`<p class="hb">${t('Handblock: il disco passa alla difesa dove sei','Handblock: the defense gets the disc where you stand')}</p>`:''}</div><div><p class="c">${need===6?t('Serve 6','Needs a 6'):t(`Serve ${need} o più`,`Needs ${need} or more`)}</p><div class="ns" aria-hidden="true">${[1,2,3,4,5,6].map(n=>`<span class="${n>=need?'y':''} ${land?n===ev.value?'hit':'dm':''}">${n}</span>`).join('')}</div>${land?'':`<p class="hb">${t('Con 1 il lancio è sempre bloccato: niente meta, il disco passa alla difesa dove sei','A 1 always blocks the throw: no goal, the defense gets the disc where you stand')}</p>`}</div><div class="dw" style="--ms:${cu.ms}ms">${dieSVG(ev.value,140,land?ok?'success':'fail':'neutral',land?0:cu.ms)}</div></div>`;startDice($('#ov-cu'))}}
  // meta
  const gk=G?.goal&&scr==='table'&&!G.verdict?`${G.goal.scorer}${G.goal.before}`:'';
  if($('#ov-g').dataset.k!==gk){$('#ov-g').dataset.k=gk;
    if(!gk)$('#ov-g').innerHTML='';
    else{const sc=G.goal.scorer,tmn=G.teams[sc];$('#ov-g').innerHTML=`<div class="goalc" data-a="skipGoal" role="status"><div class="r"></div><div class="conf" aria-hidden="true">${Array.from({length:28},(_,i)=>`<i style="left:${(i*37)%100}%;background:${[tmn.colors.primary,tmn.colors.accent,'#fff'][i%3]};animation-delay:${(i%9)*.18}s"></i>`).join('')}</div><h2>${t('META!','GOAL!')}</h2><div class="tm">${tlogo(tmn)}<span>${esc(tmn.name)}</span></div><div class="sc">${G.goal.before[0]+1} - ${G.goal.before[1]}</div><small>${t('Tocca per continuare','Tap to continue')}</small></div>`}}
  // passa il telefono
  const hk=G&&scr==='table'&&G.mode==='local'&&G.hot&&!G.roll&&!G.verdict&&G.shown.phase!=='GAME_OVER'?`${G.shown.myIndex}${G.shown.phase}${G.shown.log[0]?.id||0}`:'';
  if($('#ov-h').dataset.k!==hk){$('#ov-h').dataset.k=hk;
    if(!hk)$('#ov-h').innerHTML='';
    else{const tmn=G.teams[G.shown.myIndex],role=({PULL_ROLL:t('Eseguire il Pull (Difesa)','Throw the pull (defense)'),PULL_6_CHOICE:t('Scegliere come usare il Pull (Difesa)','Choose how to use the pull (defense)'),PULL_6_CATCH_ROLL:t('Ricevere il Pull (Attacco)','Catch the pull (offense)'),OFFENSE_PLAY:t('Giocare una carta Attacco','Play an offense card'),DEFENSE_PLAY:t('Giocare una carta Difesa','Play a defense card'),OFFENSE_ROLL:t('Tirare il dado per completare il lancio','Roll to complete the throw')})[G.shown.phase]||'';
      $('#ov-h').innerHTML=`<div class="hot"><div class="dlg" role="dialog" aria-modal="true" aria-label="${t('Passa il telefono','Pass the phone')}" tabindex="-1"><div class="ico" style="background:linear-gradient(135deg,${tmn.colors.primary},${tmn.colors.secondary})">${ic('shield-check')}</div><div class="kick">${t('Modalità Locale 2 Giocatori','Two players, same device')}</div><h2>${esc(t(`Passa il dispositivo a ${tmn.name}`,`Pass the device to ${tmn.name}`))}</h2><p class="tx">${t('Prossima azione:','Next action:')} <strong style="color:var(--ink)">${role}</strong>. ${t('Assicurati che l’avversario non guardi le tue carte!','Make sure your opponent isn’t looking at your cards!')}</p><button type="button" class="p1" data-a="unlock" data-k="unlock">${ic('eye')}${t('Sono pronto — Mostra le mie carte','I’m ready — show my cards')}</button></div></div>`;$('[data-k=unlock]',$('#ov-h'))?.focus()}}
}

/* ======================= AZIONI ======================= */
const roomCode=()=>{const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return 'PU-'+Array.from({length:4},()=>c[Math.random()*c.length|0]).join('')};
const normCode=s=>{const c=s.trim().toUpperCase().replace(/[^A-Z0-9-]/g,'');return!c?'':c.startsWith('PU-')?c:'PU-'+c};
const invite=()=>`https://konan65.github.io/pocket-ultimate/?room=${R?.code||'PU-XXXX'}&grafica=tavolo`;
function leaveToLobby(){clearT(G);clearTT();G=null;$('#tt')?.remove();scr='lobby';R=null;O=[];U.err=null;U.dd=null;U.setup=false;U.join=false;U.tab='play';$('#ov').innerHTML='';show()}
function startOnline(host){
  const a=host?S.t1:R.tid||'tequila-boom-boom', b=host?(R.opp||'tequila-boom-boom'):R.hostTeam;
  newGame('online',R.fmt,[a,b],{role:host?'host':'guest'});
}
function playCard(it){const v=G.shown,a=G.roll||G.approach?null:PU.getPlayAction(v,it);if(!a)return false;done(it.deck==='defense'?'defend':'pick');apply(a);return true}
function restoreFocus(){if(!T.focus)return;const f=$(`[data-k="${T.focus}"]`);T.focus=null;f?.focus()}
const A={
  dd:e=>{U.dd=U.dd===e.dataset.v?null:e.dataset.v;U.flt='Tutte';render()},
  flt:e=>{U.flt=e.dataset.v;render()},
  pick:e=>{const w=e.dataset.w,id=e.dataset.v;if(scr==='room'&&w==='t1')S.t1=id;else if(scr==='join')R.tid=id;else S[w]=id;U.dd=null;if(S.mode==='local'&&S.t1===S.t2)S.t2=TEAMS.find(x=>x.id!==S.t1).id;save();done('team');render()},
  lang:e=>{S.lang=e.dataset.v;PU.setLang(S.lang);save();done('lang');renderAll();tests();panelText()},
  mode:e=>{S.mode=e.dataset.v;U.dd=null;U.err=null;U.setup=true;U.join=false;if(S.mode==='local'&&S.t1===S.t2)S.t2=TEAMS.find(x=>x.id!==S.t1).id;save();render();$('#app').scrollTop=0;$('.back')?.focus()},
  back:()=>{U.setup=false;U.join=false;U.dd=null;U.err=null;render();$('#app').scrollTop=0;$(`[data-k="pm-${S.mode}"]`)?.focus()},
  joinTog:e=>{U.join=e.dataset.v==='1';U.err=null;U.dd=null;render()},
  tab:e=>{U.tab=e.dataset.v;U.dd=null;done('nav');render();$('#app').scrollTop=0},
  fmt:e=>{S.fmt=e.dataset.v;if(S.fmt==='bo3')done('fmt');save();render()},
  startCpu:()=>{done('cpu');if(S.fmt==='bo3')done('fmt');newGame('cpu',S.fmt,[S.t1,S.t2])},
  startLocal:()=>{done('hot');newGame('local',S.fmt,[S.t1,S.t2])},
  create:()=>{U.err=null;R={role:'host',code:roomCode(),fmt:S.fmt,arrived:false};if(S.offl)R.err=t('Server di collegamento non raggiungibile. Controlla la connessione e riprova.','Connection server unreachable. Check your connection and try again.');else done('create');scr='room';render()},
  rules:()=>{O.push({k:'rules'});done('rules');renderOv();if(scr!=='table')render()},
  tut:()=>{T.tut=0;$('#ov-t')?.remove();const d=document.createElement('div');d.id='ov-t';d.innerHTML=tutHTML();$('#phone').append(d);$('#app').inert=true;done('tut');$('[data-k=tn]',d).focus()},
  tutNext:()=>{if((T.tut??0)>=2)return A.tutClose(true);T.tut=(T.tut??0)+1;$('#ov-t').innerHTML=tutHTML();$('[data-k=tn]').focus()},
  tutClose:play=>{$('#ov-t')?.remove();$('#app').inert=false;S.seen=true;save();render();if(play===true)A.startCpu()},
  resume:()=>{S.pend=false;save();R={role:'host',code:'PU-4K9M',fmt:'single',arrived:true};newGame('online','single',[S.t1,'tequila-boom-boom'],{role:'host'})},
  forget:()=>{S.pend=false;save();render()},
  chat:e=>toast(t(`Nel prototipo il link non si apre: qui si aprirebbe ${e.dataset.v} con l’invito già scritto.`,`In the prototype the link doesn’t open: ${e.dataset.v} would open here with the invite written.`)),
  copy:()=>{try{navigator.clipboard?.writeText(invite()).catch(()=>{})}catch{}U.copied=true;render();clearTimeout(A.ct);A.ct=setTimeout(()=>{U.copied=false;if(scr==='room')render()},1800)},
  share:()=>toast(t('La condivisione del telefono non c’è nel prototipo.','Phone sharing is not in the prototype.')),
  leaveRoom:()=>{R=null;scr='lobby';U.err=null;show()},
  guestGo:()=>{R.tid=R.tid||'tequila-boom-boom';R.ready=true;render();if(R.known){clearTimeout(R.gt);R.gt=setTimeout(()=>{if(scr==='join'&&R){done('join');startOnline(false)}},1100)}},
  /* tavolo */
  card:e=>{const uid=e.dataset.u,c=tableCtx(),it=c.cards.find(x=>x.card.uid===uid);if(!it)return;const now=Date.now(),dbl=T.last?.uid===uid&&now-T.last.time<350;T.last={uid:dbl?'':uid,time:now};
    if(dbl){if(!playCard(it)){T.sel=uid;renderTable()}return}T.sel=T.sel===uid?null:uid;renderTable()},
  play:()=>{const c=tableCtx();if(c.selected)playCard(c.selected)},
  hand:e=>{T.manual=e.dataset.v;T.sel=null;T.focus='h-'+e.dataset.v;renderTable()},
  roll:()=>{const v=G.shown,a=rollAction(v);if(!a||G.roll||G.approach)return;T.touched=true;T.dkey='';renderTable();clearTimeout(T.touchT);T.touchT=setTimeout(()=>{T.touched=false;T.dkey='';if(G)renderTable()},2000);done('roll');apply(a)},
  passFT:()=>G.approach?0:apply({type:'PASS_FREE_THROW',player:G.shown.myIndex}),
  pullOpen:()=>{T.pullOpen=true;renderAll()},pullLook:()=>{T.pullOpen=false;renderAll()},
  pull:e=>{T.pullOpen=false;apply({type:'CHOOSE_PULL_6',player:G.shown.myIndex,choice:e.dataset.v})},
  zoom:e=>{const c=tableCtx(),side=e.dataset.side,owner=side==='mine'?c.me:c.rival,deck=owner===(c.offenseCard?c.thrower:c.v.attacker)?'offense':'defense',item=deck==='offense'?c.offenseCard:c.defenseCard;if(!item)return;O.push({k:'zoomc',item,team:G.teams[owner]});done('look');renderOv()},
  menu:()=>{O.push({k:'menu'});renderOv()},
  'm-rules':()=>{O=O.filter(o=>o.k!=='menu');A.rules()},
  'm-log':()=>{O=O.filter(o=>o.k!=='menu');O.push({k:'log'});done('menu');renderOv()},
  'm-mute':()=>{T.muted=!T.muted;renderOv()},
  'm-lang2':()=>{PU.setLang(PU.getLang()==='it'?'en':'it');S.lang=PU.getLang();save();done('lang');$('#ov-d').dataset.k='';T.handKey='';T.fkey='';T.momKey='';T.dkey='';renderAll();tests();panelText()},
  'm-leave':()=>{O=O.filter(o=>o.k!=='menu');A.leaveAsk()},
  discards:()=>{O.push({k:'discards'});done('menu');renderOv()},
  leaveAsk:()=>{if(G.shown.phase==='GAME_OVER')return leaveToLobby();O.push({k:'leave'});renderOv()},
  leaveYes:()=>{done('leave');leaveToLobby()},
  close:()=>{O.pop();renderOv()},
  bk:(e,ev)=>{if(ev&&ev.target===e&&O.length&&O[O.length-1].k!=='leave'){O.pop();renderOv()}},
  errx:()=>{G.err=null;renderTable()},
  toLobby:()=>leaveToLobby(),
  rematch:()=>{done('rematch');newGame(G.mode,G.fmt,G.teams.map(x=>x.id),{role:G.role})},
  nextGame:()=>{done('series');newGame(G.mode,G.fmt,G.teams.map(x=>x.id),{role:G.role,wins:G.series.wins,game:G.series.n+1})},
  unlock:()=>{G.hot=false;T.step=null;renderAll()},
  skipRoll:()=>finishRoll(),
  skipGoal:()=>{clearTimeout(G.goalT);G.goal=null;renderAll()},
  retry:()=>toast(t('Riprovo a collegarmi...','Trying to reconnect...')),
};

/* ======================= DISEGNO E EVENTI ======================= */
function show(){
  $('#app').style.display=scr==='table'?'none':'';if(scr==='table'){const n=$('#nav');if(n)n.hidden=true}
  if(scr!=='table'){$('#tt')?.remove();render()}else{mountTable();renderTable()}
  renderOv();panelText();
}
function render(){
  if(scr==='table')return renderTable();
  const app=$('#app'),y=app.scrollTop,fk=document.activeElement?.dataset?.k;
  app.innerHTML=scr==='lobby'?lobbyHTML():roomHTML();
  app.scrollTop=y;if(fk)$(`[data-k="${fk}"]`,app)?.focus();
  if(scr==='lobby'&&U.focusJc){const i=$('#jc');if(i){i.focus();i.setSelectionRange(99,99)}}
  app.style.display='';
  navSync();renderOv();panelText();
}
document.addEventListener('click',ev=>{
  const e=ev.target.closest('[data-a]');
  if(!e){if(U.dd&&!ev.target.closest('.ts')){U.dd=null;render()}return}
  const f=A[e.dataset.a]; if(!f)return;
  f(e,ev);
});
document.addEventListener('submit',ev=>{const f=ev.target.closest('form[data-a=joinForm]');if(!f)return;ev.preventDefault();
  const code=normCode(U.code);if(!code){U.err=t('Inserisci un codice stanza valido.','Enter a valid room code.');render();return}
  U.err=null;R={role:'guest',code,fmt:S.fmt,known:false,failed:false,ready:false,hostTeam:'gremlins'};scr='join';render();
  setTimeout(()=>{if(!R||scr!=='join'||R.code!==code)return;
    if(code==='PU-4821'){R.known=true;R.hostTeam='gremlins';R.fmt='bo3'}
    else if(code==='PU-9999')R.err=t('In questa stanza si sta già giocando. Se eri tu, resta qui: ti ricollego da solo.','A match is already being played in this room. If it was you, stay here: you’ll be back in a moment.');
    else R.failed=true;
    render()},code==='PU-4821'?900:1400)});
document.addEventListener('input',ev=>{if(ev.target.id==='jc'){U.code=ev.target.value.toUpperCase();ev.target.value=U.code;U.focusJc=true;const b=$('form[data-a=joinForm] button');if(b)b.disabled=!U.code.trim()}});
document.addEventListener('focusout',ev=>{if(ev.target.id==='jc')U.focusJc=false});
document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape')return;
  if($('#ov-t')){A.tutClose();return}
  if(O.length){O.pop();renderOv();return}
  if(U.dd){U.dd=null;render();return}
  if(G&&scr==='table'&&T.pullOpen){T.pullOpen=false;renderAll()}
});

/* ======================= PANNELLO DI PROVA ======================= */
const TESTS=[['team','Scegli una squadra dal menu a tendina'],['cpu','Avvia una partita contro il computer'],['roll','Tocca il dado per il Pull'],['pick','Scegli una carta, poi giocala (doppio tocco o «Gioca»)'],['defend','Difenditi da un lancio del computer'],['look','Tocca una carta sul tavolo per ingrandirla'],['menu','Apri il menu, gli scarti o la cronologia'],['clash','Gioca un lancio e fatti annullare da una difesa speciale: le carte restano un attimo (la tua in grigio), poi spariscono'],['draw','Resta con due carte in mano: la pescata arriva dopo che l\'azione si è risolta, volando dal mazzo alla mano'],['goal','Segna una meta (o subiscila)'],['win','Finisci una partita'],['rematch','Gioca la rivincita'],['fmt','Scegli «Al meglio delle 3»'],['series','Gioca la seconda partita di una serie'],['create','Crea una stanza online e copia il link'],['join','Entra in una stanza con il codice PU-4821'],['hot','Gioca in due sullo stesso telefono'],['leave','Esci da una partita con la conferma'],['offline','Gioca online senza connessione'],['rules','Leggi le regole'],['tut','Guarda «Impara con Giorgio»'],['nav','Cambia scheda in basso (Impara, Altro)'],['lang','Passa all’inglese (scheda Altro)']];
function tests(){
  if(!$('#tests'))return;
  const n=TESTS.filter(([k])=>S.done[k]).length;
  $('#tests').innerHTML=TESTS.map(([k,l])=>`<li class="${S.done[k]?'ok':''}"><span class="bx">${S.done[k]?'✓':''}</span><span>${l}</span></li>`).join('');
  $('#tn').textContent=n+'/'+TESTS.length;
}
const NAMES={L00:'Caricamento',L01:'Home',L02:'Squadre, menu aperto',L03:'Online, crea stanza',J00:'Online, entra con codice',L04:'In due, squadre e formato',L10:'Da solo, squadre e formato',L08:'Scheda Impara',L09:'Scheda Altro',L05:'Home, partita in sospeso',L06:'Regole',L07:'Impara con Giorgio',R01:'Stanza creata',R02:'Avversario arrivato',R03:'Server non raggiungibile',J01:'Entri in una stanza',J02:'Stanza piena',J03:'Stanza non trovata',M01:'Tavolo, tira il pull',M02:'Tavolo, attacchi',M03:'Carta scelta',M04:'Tavolo, difendi',M05:'Lancio per la meta',M06:'Pull perfetto',M07:'Menu della partita',M08:'Carte già giocate',M09:'Cronologia',M10:'Carta ingrandita',G01:'Meta',F01:'Fine partita, vittoria',F02:'Fine partita, sconfitta',B01:'Serie, partita vinta',B02:'Serie, partita 2 di 3',B03:'Serie vinta',B04:'Serie persa',H01:'Passa il telefono',D01:'Vuoi uscire?',D02:'Connessione persa'};
let curCode='L01';
function panelText(){if(!$('#where'))return;$('#where').textContent=curCode+' '+(NAMES[curCode]||'')}
function whereNow(){
  if(SPL)return 'L00';
  if($('#ov-t'))return 'L07';
  const top=O[O.length-1];
  if(scr==='lobby'){if(top?.k==='rules')return 'L06';if(U.setup){if(U.dd)return 'L02';return S.mode==='online'?(U.join?'J00':'L03'):S.mode==='local'?'L04':'L10'}if(U.tab==='learn')return 'L08';if(U.tab==='more')return 'L09';return S.pend?'L05':'L01'}
  if(scr==='room')return R?.err?'R03':R?.arrived?'R02':'R01';
  if(scr==='join')return R?.err?'J02':R?.failed?'J03':'J01';
  if(!G)return 'M01';
  if(top)return {menu:'M07',discards:'M08',log:'M09',zoomc:'M10',leave:'D01',rules:'L06'}[top.k]||'M01';
  if(G.mode==='online'&&S.offl&&G.connShow)return 'D02';
  if(G.mode==='local'&&G.hot&&G.shown.phase!=='GAME_OVER')return 'H01';
  if(G.goal)return 'G01';
  if(G.roll?.goal||G.verdict)return 'M05';
  const v=G.shown;
  if(v.phase==='GAME_OVER'){const w=v.winner===v.myIndex;return G.series?(seriesOver()?(w?'B03':'B04'):'B01'):(w?'F01':'F02')}
  if(v.phase==='PULL_6_CHOICE')return 'M06';
  if(v.phase==='OFFENSE_ROLL'&&PU.getActingPlayer(v)===v.myIndex&&isGoalAttempt(v))return 'M05';
  if(T.sel)return 'M03';
  if(v.phase==='PULL_ROLL')return 'M01';
  if(v.phase==='DEFENSE_PLAY'&&PU.getActingPlayer(v)===v.myIndex)return 'M04';
  return 'M02';
}
setInterval(()=>{const c=whereNow();if(c!==curCode){curCode=c;panelText()}},300);
function notes(){
  if(!$('#notes'))return;
  $('#notes').innerHTML=S.notes.map(n=>`<li><small class="mono">${esc(n.c)} · ${esc(n.at)}</small>${esc(n.t)}</li>`).join('');
  $('#ncount').textContent=S.notes.length?String(S.notes.length):'';$('#cn').hidden=!S.notes.length;
}
function syncOffline(){
  const b=$('#offl');if(b)b.setAttribute('aria-checked',!!S.offl);
  if(G&&G.mode==='online'){clearTimeout(G.connT);if(S.offl){clearTimeout(G.botT);G.connT=setTimeout(()=>{if(G){G.connShow=true;renderOv()}},1200)}else{G.connShow=false;scheduleBot();renderOv()}}
  if(scr==='room'||scr==='join'){render()}
}
const PA={
  panel:()=>$('#panel').classList.toggle('open'),
  start:async e=>{$('#panel').classList.remove('open');history.replaceState(null,'','#'+e.dataset.v);await go(e.dataset.v)},
  offl:()=>{S.offl=!S.offl;save();syncOffline();if(S.offl)done('offline')},
  simOpp:()=>{if(!(scr==='room'&&R?.role==='host'&&!R.err)){toast('Crea prima una stanza online dalla lobby (con la connessione attiva).');return}$('#panel').classList.remove('open');R.arrived=true;render();setTimeout(()=>{if(scr==='room'&&R&&R.arrived){R.opp='gremlins';startOnline(true)}},1800)},
  note:()=>{const v=$('#note').value.trim();if(!v)return;S.notes.push({t:v,c:curCode,at:new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})});$('#note').value='';save();notes()},
  copyNotes:()=>{const s=S.notes.map(n=>`[${n.c}] ${n.t}`).join('\n');try{navigator.clipboard.writeText(s).catch(()=>{})}catch{}toast('Note copiate')},
  reset:()=>{setTimeout(splash,0);clearT(G);clearTT();G=null;S=fresh();PU.setLang('it');save();$('#tt')?.remove();$('#ov').innerHTML='';O=[];R=null;scr='lobby';U=U0();$('#ov-t')?.remove();$('#app').inert=false;syncOffline();tests();notes();show();history.replaceState(null,'',location.pathname+location.search)},
};
document.addEventListener('click',ev=>{const e=ev.target.closest('#panel [data-a],#bar [data-a]');if(e&&PA[e.dataset.a])PA[e.dataset.a](e)});

/* ======================= SCENARI E COLLEGAMENTI (#CODICE) ======================= */
const ff=(pred,{lim=LIM,win=null,scores=null}={})=>{ // fa giocare i bot fino a una situazione precisa
  for(let tries=0;tries<80;tries++){
    let st=PU.createInitialGameState({scoreLimit:lim});if(scores)st={...st,scores:scores.slice()};
    for(let i=0;i<4000;i++){
      const act=PU.getActingPlayer(st);
      if(pred(viewOf(st,0),st)&&(win===null||st.phase!=='GAME_OVER'||st.winner===win))return st;
      if(st.phase==='GAME_OVER'||act===null)break;
      const a=PU.chooseBotAction(st,act); if(!a)break;
      try{st=PU.applyAction(st,a)}catch{break}
    }
  }
  return null;
};
const force6=fn=>{const r=Math.random;Math.random=()=>.99;try{return fn()}finally{Math.random=r}};
const mine=st=>PU.getActingPlayer(st)===0;
const SC={
  cpu:()=>newGame('cpu',S.fmt,[S.t1,S.t2]),
  attack:()=>newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='OFFENSE_PLAY'&&mine(st)&&!!v.lastRollEvent)}),
  defense:()=>newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='DEFENSE_PLAY'&&mine(st))}),
  goalroll:()=>newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='OFFENSE_ROLL'&&mine(st)&&isGoalAttempt(v))}),
  six:()=>{const st=ff((v,st)=>st.phase==='PULL_ROLL'&&mine(st));const p=force6(()=>PU.applyAction(st,{type:'ROLL_PULL',player:0}));newGame('cpu','single',[S.t1,S.t2],{st:p})},
  decisive:()=>{newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='PULL_ROLL'&&mine(st),{scores:[2,1]})});G.goal={scorer:0,before:[1,1]};G.scoreSeen=[2,1];renderAll();done('goal');clearTimeout(G.goalT);G.goalT=setTimeout(()=>{if(G){G.goal=null;renderAll()}},3600)},
  win:()=>newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='GAME_OVER',{win:0})}),
  lose:()=>newGame('cpu','single',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='GAME_OVER',{win:1})}),
  serie:(w,n,win)=>newGame('cpu','bo3',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='GAME_OVER',{win}),wins:w,game:n}),
  serieMid:()=>newGame('cpu','bo3',[S.t1,S.t2],{st:ff((v,st)=>st.phase==='PULL_ROLL'&&mine(st),{scores:[0,0]}),wins:[1,0],game:2}),
};
async function go(k){
  clearT(G);clearTT();G=null;$('#tt')?.remove();$('#ov-t')?.remove();$('#app').inert=false;O=[];U=U0();R=null;scr='lobby';S.pend=false;clearTimeout(U.spT);$('#splash')?.remove();SPL=false;
  switch(k){
  case 'L00':show();splash();return;
  case 'L01':S.mode='cpu';break;
  case 'L10':S.mode='cpu';U.setup=true;break;
  case 'L02':S.mode='cpu';U.setup=true;U.dd='t1';break;
  case 'L03':S.mode='online';U.setup=true;break;
  case 'J00':S.mode='online';U.setup=true;U.join=true;break;
  case 'L04':S.mode='local';U.setup=true;break;
  case 'L05':S.mode='cpu';S.pend=true;break;
  case 'L08':U.tab='learn';break;
  case 'L09':U.tab='more';break;
  case 'L06':S.mode='cpu';show();A.rules();return;
  case 'L07':S.mode='cpu';show();A.tut();return;
  case 'R01':S.mode='online';show();A.create();return;
  case 'R02':S.mode='online';show();A.create();R.arrived=true;render();return;
  case 'R03':S.mode='online';S.offl=true;syncOffline();show();A.create();return;
  case 'J01':case 'J02':case 'J03':{S.mode='online';U.setup=true;U.join=true;U.code=k==='J01'?'PU-4821':k==='J02'?'PU-9999':'PU-0000';show();$('form[data-a=joinForm]').requestSubmit();return}
  case 'M01':SC.cpu();return;
  case 'M02':SC.attack();return;
  case 'M03':SC.attack();{const c=tableCtx(),it=c.cards.find(x=>PU.isOffenseCardPlayable(x.card.typeId,c.v.trapped));if(it){T.sel=it.card.uid;renderTable()}}return;
  case 'M04':SC.defense();return;
  case 'M05':SC.goalroll();return;
  case 'M06':SC.six();return;
  case 'M07':SC.attack();O.push({k:'menu'});renderOv();return;
  case 'M08':SC.defense();O.push({k:'discards'});renderOv();return;
  case 'M09':SC.defense();O.push({k:'log'});renderOv();return;
  case 'M10':SC.defense();A.zoom({dataset:{side:'rival'}});return;
  case 'G01':SC.decisive();return;
  case 'F01':SC.win();return;
  case 'F02':SC.lose();return;
  case 'B01':SC.serie([0,0],1,0);return;
  case 'B02':SC.serieMid();return;
  case 'B03':SC.serie([1,1],3,0);return;
  case 'B04':SC.serie([0,1],2,1);return;
  case 'H01':newGame('local',S.fmt,[S.t1,S.t2]);return;
  case 'D01':SC.attack();O.push({k:'leave'});renderOv();return;
  case 'D02':S.mode='online';R={role:'host',code:'PU-4K9M',fmt:'single',arrived:true};newGame('online','single',[S.t1,'gremlins'],{role:'host'});S.offl=true;syncOffline();return;
  case 'first':S=fresh();PU.setLang('it');break;
  default:SC.cpu();return}
  save();show();syncOffline();
}
window.__go=go;window.__A=A;window.__G=()=>G;window.__T=()=>T;window.__S=()=>S;window.__scr=()=>scr;window.__O=()=>O;window.__where=whereNow;
const deep=async()=>{if(window.SITO)return;const k=decodeURIComponent(location.hash.slice(1));if(!k)return;try{await go(k)}catch(e){console.error(e)}};
addEventListener('hashchange',deep);

/* adatta il telefono a finestre basse */
const fit=()=>{const p=$('#phone');p.style.zoom=innerWidth<=480?'':Math.min(1,(innerHeight-($('#bar')?.offsetHeight||0)-40)/844)};
addEventListener('resize',fit);fit();
tests();notes();show();syncOffline();
if(location.hash.length>1&&!window.SITO)deep();else splash();
})();
