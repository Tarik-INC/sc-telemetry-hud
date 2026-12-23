# Logos dos fabricantes

SVGs copiados de [The-Star-Citizen-Wikis/star-citizen-assets](https://github.com/The-Star-Citizen-Wikis/star-citizen-assets/tree/main/logos)
(pasta `logos/`). Os logos são marcas e arte da Cloud Imperium Games / dos fabricantes
fictícios do jogo; este projeto é da comunidade e não é afiliado à CIG.

Só o da Anvil foi alterado: o ícone foi empilhado sobre o nome (mesmos traçados, com `transform`), porque em
uma linha só ele ficava pequeno demais no painel. Os demais estão como na origem.

O MFD pinta o logo com a cor do tema (`--ship`) usando o SVG só como máscara, então as cores originais
não são usadas. O mapa código-do-fabricante → arquivo e tamanho fica em `web/lib/ships.js` (`LOGOS`).
Para um logo novo, centralize a arte no `viewBox` quadrado e ajuste o tamanho até quase encostar no anel.
Vanduul (`VNCL`) não tem logo no repositório de origem; o painel mostra o código em texto.
