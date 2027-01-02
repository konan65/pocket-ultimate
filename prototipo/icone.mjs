// Estrae dal pacchetto lucide-react (lo stesso del gioco) le icone usate, come SVG pronti.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const NOMI = ['bot','globe','users','book-open','chevron-down','check','camera','sparkles','shield-check','lock','menu','rotate-ccw-clock','languages','layout-panel-top','log-out','volume-2','volume-x','x','trophy','loader-circle','circle-check','message-circle','send','copy','share-2','eye','layers','shield','swords','dices','arrow-left','chevron-right','gamepad-2','graduation-cap','settings'];
const out = {};
for (const n of NOMI) {
  const m = await import(pathToFileURL(resolve(`node_modules/lucide-react/dist/esm/icons/${n}.mjs`)).href);
  out[n === 'rotate-ccw-clock' ? 'history' : n] = m.__iconData.node.map(([tag, attrs]) => { const { key, ...a } = attrs; return `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`; }).join('');
}
writeFileSync(process.argv[2], JSON.stringify(out));
