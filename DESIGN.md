# DESIGN.md: Rota Inteligente

Referência visual: **Uber** (uber.com/br/pt-br e o design system Base) para tema, cores e componentes. Layout das telas: os **prints enviados pela equipe** (dashboard claro com navegação lateral; mapa em tela cheia com painéis flutuantes). Telas simples: pouca informação por bloco, uma ação principal por cartão.

## Regra do mapa
O mapa base **não muda**: MapLibre + deck.gl com o estilo claro `positron` do OpenFreeMap (branco, sem token). A interface flutua por cima dele. A cor no mapa fica para o status dos caminhões, as rotas e os destaques (BR-280, cerca do pátio).

## Cores (tokens em `frontend/src/style.css`)
| Token | Valor | Uso |
|---|---|---|
| `tinta` | `#000000` | texto principal, barra superior, botão principal, chip ligado |
| `tinta-2` | `#545454` | texto secundário |
| `tinta-3` | `#757575` | rótulos e texto terciário |
| `fundo` | `#ffffff` | cartões e painéis |
| `fundo-2` | `#f6f6f6` | campos, linha selecionada, hover |
| `fundo-3` | `#eeeeee` | pílulas e botões secundários |
| `borda` | `#e2e2e2` | divisórias |
| `perigo` | `#e11900` | terminal pausado, atraso |
| `sucesso` | `#05944f` | terminal operando |

Status dos caminhões (prompt + paleta Base): fila `#757575` · liberado `#276ef1` · a caminho `#ff6937` · atrasado `#e11900` · no pátio `#ffc043` · chamado `#c99400` · descarregando `#05944f` · concluído `#03703c` · perdeu a vaga `#ab1300`.

## Tipografia
A Uber Move é proprietária. Usamos a mesma cadeia de reserva do uber.com: `system-ui, "Helvetica Neue", Helvetica, Arial` (sem baixar fonte: a apresentação funciona offline). Títulos em **700**, interface em **500**, texto em 400. Números com `tabular-nums`. Placas em monoespaçada.

Escala: título de página 22 px · título de cartão 16 a 20 px · interface 14 px · rótulos 12 a 13 px.

## Forma e espaçamento
- Pílula (`rounded-full`, 36 px de altura): navegação, chips de filtro e de camada, seletor de etapas.
- Raio 8 px (`rounded-lg`, 40 px de altura): botões de ação, campos e selects.
- Raio 12 px (`rounded-xl`) + sombra `0 4px 16px rgb(0 0 0 / .16)`: cartões flutuantes sobre o mapa.
- Margem de 12 px entre os painéis e a borda do mapa; 16 px de padding interno nos cartões.

## Componentes (classes em `style.css`)
`pilula`, `pilula-escura` (sobre a barra preta), `chip-mapa` (sobre o mapa), `botao` (preto), `botao-2` (cinza), `campo`, `cartao-flutuante`, `rotulo`.

## Layout
- Navegação lateral preta de 76 px (`NavLateral.vue`), com ícone e rótulo em cada item: Mapa e os perfis Motorista, Cliente, Transportadora e Porto, que por enquanto são placeholders. Embaixo, idioma e Entrar (o login vem depois). Não há barra superior.
- Mapa da operação: só o mapa, com chips de camadas e vistas (Região, Porto) no topo. Os dados que cada perfil vê estão em `backend/DADOS-POR-PERFIL.md` e voltam nas interfaces de cada perfil.
- Caminhões: modelo 3D (`frontend/public/models/caminhao-low-poly.glb`, materiais PBR) em qualquer zoom, com no mínimo 3 px por metro (~45 px, como os carros no app da Uber), sobre um disco com a cor do status.

## Tom
Direto e operacional, em português do Brasil: "Saia às 08:36", "Pausar terminal", "Seguir caminhão". Sem jargão de IA, sem métricas inventadas: os números da tela vêm da simulação.
