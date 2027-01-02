// Genera il testo del regolamento (it/en) dal componente vero del gioco, come HTML senza classi.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { RulesModal } from '../../src/components/RulesModal';
import { setLang } from '../../src/i18n';
const strip = (h: string) => h.replace(/ class="[^"]*"/g, '').replace(/ style="[^"]*"/g, '');
function make(lang: 'it' | 'en') {
  setLang(lang);
  const html = strip(renderToStaticMarkup(<RulesModal onClose={() => {}} />));
  const title = html.match(/<h2>(.*?)<\/h2>/)![1];
  const body = html.slice(html.indexOf('</button></div>') + '</button></div>'.length).replace(/(<\/div>){3}$/, '');
  return { title, body: body.replace(/<svg[\s\S]*?<\/svg>/g, '') };
}
writeFileSync(process.argv[2], JSON.stringify({ it: make('it'), en: make('en') }));
