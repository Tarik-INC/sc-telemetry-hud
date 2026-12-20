<div align="center">

<img src="build/icon.png" alt="SC MFD" width="96" height="96">

# SC MFD

**Transforme um monitor extra em um MFD para o Star Citizen.**

[![Plataforma: Windows](https://img.shields.io/badge/plataforma-Windows-0078d4)](#instalação-rápida-windows)
[![Node.js 20+](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org)
[![Electron](https://img.shields.io/badge/app-Electron-47848f)](https://www.electronjs.org)
[![Projeto não oficial](https://img.shields.io/badge/projeto-n%C3%A3o%20oficial-orange)](#créditos-e-avisos)

</div>

Painel em tela cheia, no estilo do "Anvil MFD", que lê a [Game Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) da Alpha 5.0 e mostra a telemetria da sua nave em tempo real: escudos, sistemas, velocidade, navegação quântica, local, saldo e mais. Os botões podem disparar ações do jogo, como o trem de pouso. O visual troca sozinho conforme o fabricante da nave, e ainda há um player de rádio de internet.

<div align="center">
  <img src="docs/screenshot.png" alt="SC MFD com dados simulados" width="900">
  <br><sub>Captura com dados simulados (<code>DEV_MODE</code>)</sub>
</div>

> [!NOTE]
> Projeto **não oficial** da comunidade, sem vínculo com a Cloud Imperium Games.

## Recursos

- **Páginas plugáveis:** status dos sistemas, voo, navegação, ações, botões personalizados e depuração.
- **Botões que agem no jogo:** você liga cada botão a uma ação que o jogo libera.
- **Tema por fabricante:** 18 temas, escolhidos sozinhos conforme a nave em que você está.
- **Logo do fabricante e título `Marca - Veículo`** no painel da nave, com velocidades (SCM, boost, NAV) de 318 naves e veículos.
- **Rádio de internet:** estações do Brasil e do mundo, com busca, favoritos e volume.
- **Escolha de monitor** com tela cheia, lembrando a última escolha.
- **Modo de teste** (`DEV_MODE`) com dados simulados, sem o jogo e sem passphrase.

## Como funciona

```
Star Citizen ──gRPC 127.0.0.1:2942──► ponte Node (server/) ──WebSocket──► MFD (web/)
               (passphrase só aqui)                                       tela cheia no monitor extra
```

A ponte conversa com o jogo e serve as páginas do MFD. A passphrase fica só nela e nunca chega ao navegador.

## Instalação rápida (Windows)

1. Ative a telemetria no jogo (veja [abaixo](#ligar-a-telemetria-no-jogo)).
2. Baixe, na página de Releases do repositório, o instalador `SC MFD Setup x.y.z.exe` ou o `SC MFD-x.y.z-portable.exe` (roda sem instalar). Não precisa de Node nem de Chrome.
3. Abra o **SC MFD**. Se não houver passphrase salva, ou se o jogo a recusar, o app abre um formulário que pede a **Game Telemetry Passphrase** e explica onde pegá-la no jogo. Ela fica em `%APPDATA%\SC MFD\config.local.json`.
4. Com mais de um monitor, o app abre em tela cheia no monitor extra.

> [!NOTE]
> O instalador ainda não é assinado, então o Windows pode avisar "editor desconhecido" (SmartScreen). Clique em *Mais informações* e depois em *Executar assim mesmo*.

> [!TIP]
> O jogo só recusa a passphrase quando está aberto. Com ele fechado, o app mostra "NO TELEMETRY". Para ver o MFD sem o jogo, defina `DEV_MODE=1` antes de abrir o app.

## Ligar a telemetria no jogo

Em Options, vá ao fim da lista, na seção **Comms, FOIP, VR & Head Tracking**:

- **Game Telemetry** = Yes
- **Game Telemetry Actions** = Yes (para os botões dispararem ações, como o trem de pouso)
- **Game Telemetry Debug Info** = Yes (opcional, alimenta a página DBG)
- Clique em **Game Telemetry Passphrase** para copiar a passphrase.

Ou, no `StarCitizen\LIVE\user.cfg`:

```ini
server.game.telemetry.enabled = 1
server.game.telemetry.trigger.actions.enabled = 1
server.game.telemetry.debug.displayinfo = 1
```

## Rodar pelo código

Precisa do [Node.js 20+](https://nodejs.org).

```bash
npm install
copy config.local.example.json config.local.json   # cole a passphrase dentro
npm start
```

Abra `http://127.0.0.1:8742` no monitor extra e aperte **F** (ou dê dois cliques) para tela cheia. No Windows, o `iniciar-mfd.bat` faz tudo de uma vez: confere o Node e a passphrase, instala as dependências, sobe a ponte e abre o MFD numa janela do Chrome ou Edge.

| Comando | O que faz |
|---|---|
| `npm start` | Sobe a ponte e conecta ao jogo |
| `npm run dev` | Modo de teste: dados simulados, sem jogo e sem passphrase (equivale a `DEV_MODE=1`) |
| `npm run mock` | Dados simulados de uma nave (`MOCK_SHIP=anvil` para um F8C, `MOCK_SHIP=tour` troca de nave a cada 8 s) |
| `npm run app` / `npm run app:dev` | Abre o app desktop (Electron) direto do código, normal ou com dados simulados |
| `npm run dist` | Gera o instalador e o portable em `dist/` |
| `npm run naves` | Atualiza a base de naves (`web/data/ships.json`) |

> [!TIP]
> Para gerar o instalador pelo GitHub, crie uma tag `vX.Y.Z`. O workflow `.github/workflows/release.yml` compila no Windows e anexa os arquivos à Release.

## Uso

| Tecla | Ação |
|---|---|
| **F** | Alterna tela cheia |
| **M** (ou dois cliques) | Escolhe o monitor |
| **S** | Configurações e passphrase (app desktop) |
| **T** | Percorre AUTO e todos os temas |
| **←** **→** ou **1** a **0** | Troca de página (também dá para deslizar o dedo, em tela touch) |

Na URL, `?page=nav` abre direto numa página (útil para ter dois monitores com páginas diferentes) e `?theme=drake` força um tema.

### Layout

- **Parte de cima:** carrossel de páginas, trocado pelas setas ‹ › da aba verde.
- **Barra da direita:** reserva de boost.
- **Barra de baixo (fixa):** COUPLED, CRUISE, GEAR, VTOL, modo (NAV/SCM), alarmes HIT/MISL/PROX, altitude, armistício, CrimeStat, **rádio** (com o local e a jurisdição em uma linha pequena), saldo, taxa do feed, FPS do servidor, ping e hora.

| Página | Conteúdo |
|---|---|
| `status` | SYSTEM STATUS: escudos por face, sistemas (OK, CHECK ou FAIL), velocidade com régua SCM/BST/NAV, contramedidas, armas, escudo e casco |
| `flight` | Velocidade, rumo, densidade do ar, altitude, V/S, radar, hidrogênio, combustível QT, ESP, G-SAFE, LIMITER e portas |
| `nav` | NAVIGATION: destino quântico, distância, velocidade, tempos, progresso, spool, calibração e contrato rastreado |
| `act` | Todas as ações que o jogo libera, por categoria, para descobrir nomes e testar |
| `custom` | Seus botões, de `config.json → custom` |
| `dbg` | FPS, frame time, GPU, VRAM, ping e FPS do servidor (exige Game Telemetry Debug Info) |

## Configuração

Os ajustes ficam em `config.json` (versionado). O que é seu, como a passphrase, vai em `config.local.json`, que o git ignora.

### Botões do painel

COUPLED, CRUISE, GEAR, MODE, ESP, G-SAFE, LIMITER e DOORS mostram o estado do jogo. Eles só viram botões clicáveis quando você liga cada um a uma ação em `config.json → actions` e o jogo libera essa ação. Já vêm ligados `gear` (`v_toggle_landing_system`) e `mode` (`v_master_mode_set_scm`). Para os outros, abra a página `act`, ache o nome da ação e coloque no config.

### Naves

A API não informa as velocidades máximas da nave, então o MFD usa a base `web/data/ships.json`, gerada pelo `npm run naves` a partir do [scunpacked-data](https://github.com/StarCitizenWiki/scunpacked-data). Rode o comando de novo depois de um patch. A nave é achada pelo `class_name` que a telemetria envia; se a variante não estiver na base, o MFD usa a mais parecida. Para corrigir uma nave na mão, use `config.json → ships`, onde `match` é um trecho do nome ou da classe e tem prioridade sobre a base:

```json
"ships": [{ "match": "F8C", "scm": 218, "boost": 445, "nav": 1075 }]
```

### Temas

`config.json → theme: "auto"` (padrão) escolhe o tema pelo fabricante da nave: Aegis, Anvil, Drake, RSI, MISC, Origin, Crusader, Mirai, Kruger, Argo, Esperia, Consolidated Outland, Gatac, Grey's Market, Greycat, Tumbril, Aopoa e Banu. Sem nave, vale `themeFallback` (`aegis`). As cores são uma interpretação própria, não oficial. Os temas ficam em `web/themes.css` (Aegis e Anvil em `web/mfd.css`); para mudar um, edite as cores do bloco.

### Rádio

O botão **ESTAÇÕES** abre o navegador de rádios, com a aba **BUSCAR** (país, com o Brasil por padrão, e busca pelo nome, das mais ouvidas para as menos) e a aba **FAVORITOS**. Favoritos, última estação, volume e país ficam salvos, e o rádio nunca toca sozinho ao abrir.

- As estações vêm do catálogo aberto [Radio Browser](https://www.radio-browser.info), consultado pela ponte (`/api/radio/*`). O áudio toca direto na página. Precisa de internet.
- Estações em HLS (`.m3u8`, cerca de 10% do catálogo) ficam ocultas, porque o player nativo nem sempre as toca. Se uma estação não tocar, o painel mostra **SEM SINAL**.
- O app só toca o link: os streams pertencem às rádios. Não mostra o título da música em exibição.

## Estendendo

### Nova página

Crie `web/pages/minha.js` e adicione `"minha"` em `config.json → pages`.

```js
import { mountShip } from '../lib/ship.js';   // opcional: painel da nave pronto
export default {
  label: 'MINHA',
  mount(el, api) {
    this.k = api.ui.build(el, `
      <div style="display:grid;grid-template-columns:37% 1fr;gap:.45em">
        <div data-k="ship"></div>
        <div class="cell">${api.ui.tab('MINHA PÁGINA')}
          <div class="lbl">VELOCITY</div><div class="xl" data-k="v"></div>
          ${api.ui.toggle('g', 'GEAR', { control: 'gear' })}
        </div>
      </div>`);
    this.ship = mountShip(this.k.ship, 'ring');
  },
  update(frame, api) {
    this.ship(frame);
    api.ui.text(this.k.v, api.ui.num(frame.vehicle?.state?.flight?.instruments?.speed));
    api.ui.setToggle(this.k.g, this.k.gSt, frame.vehicle?.state?.flight?.state?.gear?.endsWith('DEPLOYED'));
  },
};
```

`frame` é o `TelemetryStreamResponse` do jogo, com os nomes do `.proto` (`snake_case`, enums como texto, como `VEHICLE_MASTER_MODE_SCM`). Campos ausentes vêm `undefined`. A referência está na [documentação da API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/).

Helpers em `web/lib/ui.js`: `build`, `text`, `num`, `pct`, `dist`, `duration`, `bar`, `tab`, `toggle`, `setToggle`, `speedScale`, `enumName`. Classes CSS prontas: `cell`, `panel`, `lbl`, `xl`, `lg`, `bar`, `badge`, `tgl`. A barra de baixo fica em `web/lib/statusbar.js` e o painel da nave em `web/lib/ship.js`.

## Segurança

- A passphrase fica só na ponte (`config.local.json`, fora do git) e nunca vai para o navegador.
- A ponte escuta só em `127.0.0.1`. Se você mudar `listen.host` para `0.0.0.0` (para usar um tablet), qualquer aparelho da rede poderá ver a telemetria e apertar os botões.
- A ponte só dispara ações que o jogo listou em `ListTriggerableActions`.

## Atualizando para um patch novo

Baixe o SDK da versão nova na [página de download](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/) e troque a pasta `proto/sc` pela de `crates/sc-telemetry-proto/proto/sc`. Os `.proto` daqui são do SDK 5.0.4.

## Créditos e avisos

Este projeto só existe graças a materiais abertos da comunidade. Obrigado a:

- **[The Star Citizen Wikis](https://github.com/The-Star-Citizen-Wikis/star-citizen-assets)**, pelo repositório `star-citizen-assets`. Os logos dos fabricantes que aparecem no painel da nave (`web/logos/`) vêm de lá, extraídos dos arquivos do jogo e de outras fontes da comunidade, e limpos e padronizados por eles. A procedência de cada arquivo está no [README dos logos](https://github.com/The-Star-Citizen-Wikis/star-citizen-assets/tree/main/logos).
- **[StarCitizenWiki/scunpacked-data](https://github.com/StarCitizenWiki/scunpacked-data)**, pela base aberta com os dados das naves usada em `web/data/ships.json`.
- **[Radio Browser](https://www.radio-browser.info)**, pelo catálogo comunitário de estações de rádio.
- **Rajdhani** (Indian Type Foundry) e **Share Tech Mono** (Carrois Apostrophe), fontes sob a [SIL Open Font License 1.1](https://openfontlicense.org), via Google Fonts.

> [!IMPORTANT]
> Star Citizen, os logos e os nomes dos fabricantes pertencem à Cloud Imperium Games e aos seus respectivos donos. Este projeto é independente, não oficial e não tem vínculo com a CIG. Os arquivos em `proto/` vêm do Star Citizen SDK, sob a Star Citizen Developer Terms and Licence (uso gratuito e não comercial).
