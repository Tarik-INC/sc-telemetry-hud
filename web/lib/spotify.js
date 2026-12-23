// Modo Spotify: controla o app do Spotify do PC onde a ponte roda, pelos controles de mídia do sistema (server/media.js).
// O som sai desse PC, mesmo que o MFD esteja aberto num tablet.
import * as ui from './ui.js';
import { icon } from './radio.js';

const POLL_MS = 1500;

/** O que mostrar para cada resposta de /api/media/state (null = ainda sem resposta). */
function view(st) {
  if (!st) return ['Conectando…', ''];
  if (!st.available) return ['Indisponível neste sistema', 'O modo Spotify funciona no Windows 10+ e no Linux'];
  if (!st.running) return ['Spotify fechado', 'Abra o app do Spotify no PC'];
  if (!st.title) return ['Nada tocando', 'Escolha uma música no app do Spotify'];
  return [st.title, st.artist];
}

/** Monta o modo Spotify em `panel`; o estado vai para o cabeçalho por onState(texto, cor). Devolve { setActive(on) }. */
export function mountSpotify(panel, onState) {
  panel.innerHTML = `
    <div class="rd-now">
      <img class="rd-ico" data-k="ico" alt="" hidden referrerpolicy="no-referrer">
      <div class="rd-txt"><div class="v rd-name ellipsis" data-k="name"></div><div class="lbl tiny ellipsis" data-k="meta"></div></div>
    </div>
    <div class="rd-ctl">
      <button type="button" class="rd-btn" data-k="prev" title="Faixa anterior">${icon('prev')}</button>
      <button type="button" class="rd-btn rd-play" data-k="play" title="Tocar / pausar"></button>
      <button type="button" class="rd-btn" data-k="next" title="Próxima faixa">${icon('next')}</button>
    </div>`;
  const k = ui.refs(panel);
  let st = null;
  let active = false;
  let timer = null;
  let seq = 0;          // descarta respostas que chegam atrasadas
  let shownIcon = '';

  function render() {
    const [name, meta] = view(st);
    ui.text(k.name, name);
    ui.text(k.meta, meta);
    const playing = !!st?.running && st.playing;
    onState(playing ? '● TOCANDO' : st?.running ? 'PAUSADO' : '', playing ? 'ok' : 'dim');
    for (const b of [k.prev, k.play, k.next]) b.disabled = !st?.running;
    // Só troca o SVG quando muda: recriá-lo a cada leitura pode engolir um clique.
    const wanted = playing ? 'pause' : 'play';
    if (wanted !== shownIcon) { k.play.innerHTML = icon(wanted); shownIcon = wanted; }
    k.play.classList.toggle('on', playing);
    const art = st?.running && st.art && k.ico.dataset.bad !== st.art ? st.art : '';
    if (art) { if (k.ico.getAttribute('src') !== art) k.ico.src = art; k.ico.hidden = false; } else { k.ico.hidden = true; k.ico.removeAttribute('src'); }
  }

  async function poll() {
    clearTimeout(timer);
    const mine = ++seq;
    let next = null;
    try {
      const r = await fetch('/api/media/state');
      if (r.ok) next = await r.json();
    } catch { /* ponte fora do ar: volta a "Conectando…" */ }
    if (!active || mine !== seq) return;
    st = next;
    render();
    timer = setTimeout(poll, POLL_MS);
  }

  const post = (cmd) => fetch(`/api/media/${cmd}`, { method: 'POST' }).catch(() => {});

  for (const [button, cmd] of [[k.prev, 'prev'], [k.play, 'toggle'], [k.next, 'next']]) {
    button.addEventListener('click', async () => {
      await post(cmd);
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(poll, 250); // o Spotify leva um instante para refletir o comando
    });
  }
  k.ico.addEventListener('error', () => { k.ico.dataset.bad = k.ico.getAttribute('src') ?? ''; k.ico.hidden = true; });
  render();

  return {
    setActive(on) {
      active = on;
      seq++;
      clearTimeout(timer);
      if (on) { st = null; render(); poll(); } else post('pause');
    },
  };
}
