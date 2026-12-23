// Painel de música (canto inferior direito): abas RÁDIO (padrão) | SPOTIFY. Trocar de aba pausa a outra fonte.
import * as ui from './ui.js';
import { mountRadio, icon } from './radio.js';
import { mountSpotify } from './spotify.js';

/** Monta o painel em `panel`. Devolve { setLocation(texto) }. */
export function mountPlayer(panel) {
  panel.innerHTML = `
    <div class="rd-top">
      <div class="rd-modes">
        <button type="button" class="rd-mode on" data-k="radio">${icon('radio')}RÁDIO</button>
        <button type="button" class="rd-mode" data-k="spotify">${icon('music')}SPOTIFY</button>
      </div>
      <span class="tiny rd-state" data-k="state"></span>
      <span class="tiny dim rd-loc ellipsis" data-k="loc"></span>
    </div>
    <div class="rd-body" data-k="radioBody"></div>
    <div class="rd-body" data-k="spotifyBody" hidden></div>`;
  const k = ui.refs(panel);
  const states = { radio: ['', 'dim'], spotify: ['', 'dim'] };
  let mode = 'radio';

  const showState = () => {
    const [txt, tone] = states[mode];
    ui.text(k.state, txt);
    ui.cls(k.state, `tiny rd-state ${tone}`);
  };
  const report = (m) => (txt, tone) => { states[m] = [txt, tone]; showState(); };
  const sources = {
    radio: mountRadio(k.radioBody, report('radio')),
    spotify: mountSpotify(k.spotifyBody, report('spotify')),
  };

  for (const m of Object.keys(sources)) {
    k[m].addEventListener('click', () => {
      if (m === mode) return;
      sources[mode].setActive(false);
      mode = m;
      for (const n of Object.keys(sources)) { k[n].classList.toggle('on', n === m); k[`${n}Body`].hidden = n !== m; }
      sources[m].setActive(true);
      showState();
    });
  }
  return { setLocation: (t) => ui.text(k.loc, t) };
}
