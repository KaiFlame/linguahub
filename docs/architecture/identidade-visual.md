# Identidade visual — Rose Quartz Evening

A Etapa 04 adota a paleta Rose Quartz Evening como identidade institucional do LinguaHub. Ela prevalece sobre a antiga predominância verde no protótipo conceitual. O HTML anterior orienta a hierarquia e os fluxos. O esboço disponível orienta a composição geral do dashboard, com uma faixa de destaque em bordô e elementos orgânicos. Os números do esboço são ilustrativos.

A assinatura do produto é **LinguaHub — Seu aprendizado, conectado.** A marca combina o nome com o contorno de um livro aberto. A ilustração vetorial original de destaque reúne livro, balão de fala e formas fluidas. As cores quentes concentram-se nessa área, nos estados ativos e nas ações principais. Creme, branco e espaços em branco dão continuidade às páginas de estudo.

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

## Componentes e estados

- A pilha tipográfica usa fontes de sistema, com hierarquia de títulos, texto corrente e metadados. Tamanhos usam `rem` ou escalas fluidas. A interface funciona sem buscar fontes na rede.
- Lucide é a biblioteca de ícones de interface. A licença declarada no pacote instalado é ISC. Ícones que acompanham texto ficam ocultos de leitores de tela. Controles exclusivamente icônicos recebem rótulo acessível.
- `StudyLayout` fornece a navegação lateral, a navegação compacta, o seletor de idioma e o acesso ao perfil. A seleção da página também é exposta no DOM. O link de salto leva ao conteúdo principal.
- `.button-primary`, `.button-secondary` e `.button-danger` identificam ações principais, de apoio e destrutivas. `.field`, `.actions`, `.panel`, `.tabs` e `.stack` mantêm formulário, espaçamento e agrupamento visual consistentes.
- `Dialog` usa o elemento nativo `dialog`, título acessível e fechamento por Escape. Exclusões mostram a ação a confirmar. O caderno usa abas semânticas e alternância por teclado.
- `Loading`, `EmptyState` e `ErrorNotice` dão tratamento comum aos estados de consulta. Mensagens de sucesso e erros de estudo trazem texto. Gráficos complementam os valores da API com rótulos e unidades.
- Use foco visível, suporte a zoom, áreas interativas confortáveis e a preferência `prefers-reduced-motion` ao estender os estilos. Em tela estreita, os painéis se reorganizam verticalmente e a ação continua próxima do conteúdo.

A entrada de referência desta tarefa contém um PNG do esboço, além da especificação textual da paleta. Não foi localizada uma segunda imagem de referência de formas orgânicas. As curvas foram interpretadas a partir do esboço disponível e da descrição da tarefa.
