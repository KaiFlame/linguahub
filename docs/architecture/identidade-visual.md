# Identidade visual — Rose Quartz Evening

A Etapa 04 adota a paleta Rose Quartz Evening como identidade institucional do LinguaHub. Ela prevalece sobre a antiga predominância verde no protótipo conceitual. O HTML anterior orienta a hierarquia e os fluxos. O esboço disponível orienta a composição geral do dashboard, com uma faixa de destaque em bordô e elementos orgânicos. Os números do esboço são ilustrativos.

A assinatura do produto é **LinguaHub — Seu aprendizado, conectado.** A marca combina o nome com o contorno de um livro aberto. A ilustração vetorial original de destaque reúne livro, balão de fala e formas fluidas. As cores quentes concentram-se nessa área, nos estados ativos e nas ações principais. Creme, branco e espaços em branco dão continuidade às páginas de estudo.

A Etapa 04.1 reserva o bordô para a saudação, a marca e o estado ativo. Uma
superfície verde dá destaque à fila de revisão. Em seguida, vêm as ações
rápidas, os indicadores, o gráfico, a atividade recente e os sinais de
dificuldade. A área de texto do destaque tem espaço próprio. Em telas
estreitas, a ilustração ocupa somente o canto superior e o objetivo usa a
largura disponível abaixo dela. [Evidências da Etapa 04.1](../evidence/etapa-04-1.md).

## Tokens de cor

| Token CSS | Cor | Uso |
| --- | --- | --- |
| `--cream` | `#FFFCF8` | Fundo da aplicação e superfícies de apoio |
| `--surface` | `#FFFFFF` | Navegação, formulários e cartões |
| `--wine` | `#64242F` | Marca, navegação ativa, destaque e texto de ênfase |
| `--accent` | `#B44446` | Ações e detalhes institucionais |
| `--coral` | `#FC8F8F` | Formas, detalhes de destaque e superfícies decorativas |
| `--line` | `#DFD9D8` | Separadores e contornos discretos |
| `--rose` | `#F8E9E8` | Superfícies suaves e marcação da seleção |
| `--text` | `#30282A` | Texto principal |

Os pares institucionais calculados pela luminância relativa sRGB são texto sobre creme **14,04:1**, branco sobre bordô **11,44:1**, branco sobre vermelho **5,45:1** e bordô sobre rosa suave **9,71:1**. Coral sobre branco tem **2,22:1** e fica reservado à decoração. Para texto corrente, o alvo é **4,5:1**. A medição destes pares não equivale a uma auditoria completa de conformidade. [WCAG 2.2, contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

A configuração em `frontend/src/types/languages.ts` concentra as cores, a saudação e o código de localidade dos idiomas. Bandeira ou faixa cromática acompanha o nome textual do idioma. O tema geral continua em creme e bordô. A disponibilidade de inscrição vem do catálogo da API. Os acentos definidos para outros idiomas mantêm a identidade preparada para a expansão do catálogo.

## Acentos complementares

`data-tone` seleciona as variáveis de superfície, texto e contorno no contexto
do módulo. Preserve o texto ou o ícone acompanhado de rótulo ao reutilizar
essas cores.

| Contexto | Superfície | Texto | Contraste sRGB |
| --- | --- | --- | --- |
| Flashcards (`cards`) | `#F1EDF9` | `#52406E` | 7,86:1 |
| Revisão (`review`) | `#E8F3EA` | `#315A42` | 6,90:1 |
| Atividade de estudo (`study`) | `#EAF2FA` | `#2D516D` | 7,40:1 |
| Dificuldades (`difficulty`) | `#FAEEE5` | `#77472F` | 6,76:1 |

Azul de marcação `#567E9C` é aplicado às barras, com contraste de 4,32:1
sobre branco. Os valores usam texto azul escuro. A cor institucional continua
nas ações principais e no foco. [WCAG 2.2, contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

Nos atalhos, as superfícies brancas dão precedência à ação principal de
revisão. Os acentos aparecem nos ícones e ganham área no hover. As abas e a
navegação selecionadas usam um traço além do preenchimento. O SVG usa o coral
institucional `#FC8F8F`, e o gráfico usa um realce translúcido para preservar
as linhas de referência sob o dia selecionado.

| Estado ou elemento | Tokens | Contraste sRGB |
| --- | --- | --- |
| Limite dos campos em branco | `--outline` `#947178` e `--surface` | 4,29:1 |
| Limite dos campos em creme | `--outline` e `--cream` | 4,20:1 |
| Limite dos campos em rosa suave | `--outline` e `--rose` | 3,64:1 |
| Erro e resposta incorreta | `--error` `#8B283A` e `--error-bg` `#FBECEE` | 7,45:1 |
| Confirmação e correção | `--success` `#315A42` e `--success-bg` `#EDF6EE` | 7,12:1 |

Confirmar uma ação usa verde e uma mensagem explícita. Erros usam vinho,
rótulo e traço lateral nos alertas. Mensagens informativas usam creme.
Os contornos de cartões têm função decorativa. As bordas dos campos e os
indicadores de seleção foram medidos como elementos de interface.
[WCAG 2.2, contraste não textual](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

## Componentes e estados

- A pilha tipográfica usa fontes de sistema, com hierarquia de títulos, texto corrente e metadados. Tamanhos usam `rem` ou escalas fluidas. A interface funciona sem buscar fontes na rede.
- Lucide é a biblioteca de ícones de interface. A licença declarada no pacote instalado é ISC. Ícones que acompanham texto ficam ocultos de leitores de tela. Controles exclusivamente icônicos recebem rótulo acessível.
- `StudyLayout` fornece a navegação lateral, a navegação compacta, o seletor de idioma e o acesso ao perfil. A seleção da página também é exposta no DOM. O link de salto leva ao conteúdo principal.
- `.button-primary`, `.button-secondary` e `.button-danger` identificam ações principais, de apoio e destrutivas. `.field`, `.actions`, `.panel`, `.tabs` e `.stack` mantêm formulário, espaçamento e agrupamento visual consistentes.
- `Dialog` usa o elemento nativo `dialog`, título acessível e fechamento por Escape. Exclusões mostram a ação a confirmar. O caderno usa abas semânticas e alternância por teclado.
- `Loading`, `EmptyState` e `ErrorNotice` dão tratamento comum aos estados de consulta. Mensagens de sucesso e erros de estudo trazem texto. Gráficos complementam os valores da API com rótulos e unidades.
- Use foco visível, suporte a zoom, áreas interativas confortáveis e a preferência `prefers-reduced-motion` ao estender os estilos. Em tela estreita, os painéis se reorganizam verticalmente e a ação continua próxima do conteúdo.
- As barras de atividade são botões com data, quantidade em minutos e seleção disponível para tecnologias assistivas. Mouse, toque e teclado alteram a leitura diária. O gráfico mostra os sete dias locais mais recentes. Os três indicadores distinguem o total de cartões do idioma e os registros em 30 dias.
- Em telas estreitas, o espaço de rolagem reserva lugar para a navegação inferior e as áreas seguras do dispositivo. Formulários têm controles com pelo menos 44 px de altura. Os diálogos preservam rolagem interna e retornam o foco ao acionador quando ele ainda existe. [Refluxo](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) · [Tamanho mínimo de alvo](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
- A biblioteca gramatical e o tutor usam o mesmo `Dialog` e os estados de consulta existentes. A explicação, o exemplo e as fontes ficam agrupados no resultado. Atribuição e endereço da seção são visíveis. As ações de preparar nota e cartão conduzem aos formulários de confirmação já existentes.

As referências visuais disponíveis são o PNG do esboço da Etapa 04, a
especificação textual da paleta e o HTML conceitual. A imagem independente de
formas orgânicas seguiu indisponível na Etapa 04.1.
