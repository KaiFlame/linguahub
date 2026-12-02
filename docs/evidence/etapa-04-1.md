# Etapa 04.1 — Refinamento de UX/UI

Execução em 02/12/2026 na branch `refactor/etapa-04-1-ux-ui`, criada a partir
de `0219bc9`, commit verificado de `feat/etapa-04-frontend`. A análise usou a
Memória Mestra local, o README, a documentação da Etapa 04, a identidade
visual, os contratos da API, o HTML conceitual, o esboço visual compartilhado e
as capturas reais do desktop e celular. A especificação textual forneceu os
códigos exatos da paleta. A imagem independente de formas orgânicas continuou
indisponível. [Base de comparação](etapa-04.md) · [Identidade visual](../architecture/identidade-visual.md).

## Problemas e decisões

| Observação na Etapa 04 | Resultado da revisão |
| --- | --- |
| Em celular, a ilustração cruzava a área de leitura e a revisão dividia o destaque com a saudação | Saudação, idioma e objetivo têm área própria. O painel verde mostra a fila atual e oferece a criação do primeiro cartão em contas sem cartões. |
| Indicadores visualmente uniformes e ações abaixo do gráfico | Atalhos aparecem antes dos indicadores. Lavanda, verde, azul e pêssego identificam cartões, revisão, estudo e dificuldades com texto e ícones. |
| Escala implícita no gráfico de atividade e referência a 30 dias junto das barras de sete | Eixo em minutos, intervalo de datas explícito, total de sete dias e leitura numérica diária com mouse, toque e teclado. O resumo em 30 dias fica nos indicadores. |
| Cartões, diálogos e cabeçalho ocupavam espaço excessivo em telas estreitas | Menos altura no acesso e na revisão, indicadores compactos, cursores e rótulos visíveis. Rodapé móvel considera a área segura, e os diálogos mantêm rolagem interna. |
| Foco de retorno e movimento da revelação precisavam de prova entre motores | Escape devolve o foco ao acionador usado pelo teclado. A revelação respeita `prefers-reduced-motion`. Texto extenso aparece integralmente no detalhe da anotação. |

A revisão foi incremental. O SVG original e os componentes de campo,
notificação, diálogo, estado vazio e identificação do idioma permanecem em
uso. Tokens por contexto permitem reutilizar o mesmo sistema visual na
biblioteca, trilhas, referências e tutor futuramente. Barras e contagens
mostram registros de atividade. O recorte recente de dificuldades exibe
recorrências devolvidas pelo servidor e tópicos com ocorrências. Na agregação,
a API agrupa respostas em minúsculas. O detalhe do erro preserva a grafia do estudante.

## Comparação visual

As capturas abaixo mostram a aplicação real no Chrome com Compose e dados
fictícios. As imagens móveis da Etapa 04.1 enquadram a janela do navegador.
As anteriores foram documentadas em página inteira, com o menu fixo à janela.

| Tela | Etapa 04 | Etapa 04.1 |
| --- | --- | --- |
| Visão geral · desktop | [1440 px](screenshots/etapa-04/dashboard-1440.png) | [1440 px](screenshots/etapa-04-1/dashboard-1440.png) |
| Visão geral · celular | [390 px](screenshots/etapa-04/dashboard-390.png) | [390 px](screenshots/etapa-04-1/dashboard-390.png) · [Leitura do gráfico](screenshots/etapa-04-1/grafico-interativo-390.png) |
| Acesso | [1280 px](screenshots/etapa-04/01-entrada-1280.png) | [1280 px](screenshots/etapa-04-1/01-entrada-1280.png) · [390 px](screenshots/etapa-04-1/01-entrada-390.png) |
| Onboarding | — | [1440 px](screenshots/etapa-04-1/08-onboarding-1440.png) · [390 px](screenshots/etapa-04-1/08-onboarding-390.png) |
| Meus idiomas | [1440 px](screenshots/etapa-04/02-idiomas-1440.png) | [1440 px](screenshots/etapa-04-1/02-idiomas-1440.png) · [390 px](screenshots/etapa-04-1/02-idiomas-390.png) |
| Caderno e dificuldades | [Caderno](screenshots/etapa-04/03-caderno-1440.png) · [Detalhe](screenshots/etapa-04/04-erro-1440.png) | [Caderno, 390 px](screenshots/etapa-04-1/03-caderno-390.png) · [Detalhe, 390 px](screenshots/etapa-04-1/04-erro-390.png) |
| Flashcards e revisão | [Flashcards](screenshots/etapa-04/05-flashcards-1440.png) · [Revisão](screenshots/etapa-04/06-revisao-1440.png) | [Flashcards, 390 px](screenshots/etapa-04-1/05-flashcards-390.png) · [Revisão, 1440 px](screenshots/etapa-04-1/06-revisao-1440.png) · [Revisão, 390 px](screenshots/etapa-04-1/06-revisao-390.png) |
| Progresso | [1440 px](screenshots/etapa-04/07-progresso-1440.png) | [1440 px](screenshots/etapa-04-1/07-progresso-1440.png) · [390 px](screenshots/etapa-04-1/07-progresso-390.png) |

Também foram capturadas as larguras de [320](screenshots/etapa-04-1/dashboard-320.png),
[768](screenshots/etapa-04-1/dashboard-768.png),
[1024](screenshots/etapa-04-1/dashboard-1024.png) e
[1280 px](screenshots/etapa-04-1/dashboard-1280.png) na Visão geral.
O conjunto versionado inclui 23 capturas do Chrome e uma
[captura a 390 px no WebKit para Windows](screenshots/etapa-04-1/dashboard-webkit-390.png).

## Evidências e reprodução

Use a [primeira execução do README](../../README.md#primeira-execução) para
subir o ambiente. Os ensaios próprios criam projetos Compose independentes
com contas fictícias e portas dinâmicas. O segundo idioma existe somente no
banco descartável do teste de troca. As migrações executadas são as mesmas da
Etapa 04. [Verificações](../../README.md#verificações) · [Contrato da API](../architecture/api.md).

O ambiente foi Windows 11 x64, build 26300, com Docker Engine 29.8.0
`linux/amd64`, Compose 5.5.1, Node 22.14.0, Python 3.11.9 e Playwright 1.62.1.

| Comando | Resultado observado |
| --- | --- |
| `python scripts/verify_frontend.py` | 13 grupos de verificações passaram no Chrome 158.0.8127.37. O trecho automatizado entre onboarding e progresso levou 4,388 s. |
| `python scripts/verify_frontend.py --browser webkit` | Os mesmos 13 grupos passaram no WebKit 26.5 para Windows. O trecho automatizado levou 10,112 s. |
| `docker compose config --quiet` e `python scripts/smoke.py` | Passaram. O teste confirmou proxy, rede, papéis do banco, pgvector, persistência e restore da carga fictícia em 6,63 s com inicialização. |
| `python scripts/verify_learning.py` | Passou. Confirmou RLS, isolamento de contas, reenvios e restauração com API validada em 15,32 s. |
| `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build` | Passaram no front-end. |
| Ruff, mypy, Pytest e Bandit | Passaram no ambiente Python existente, com 12 testes de backend. |
| `npm audit --audit-level=moderate` e `pip-audit --strict` | Nenhuma vulnerabilidade conhecida nas bases consultadas. |
| Gitleaks 8.30.1 no diff de entrega | Sem achados. Os quatro valores de senha do `.env` local também estavam ausentes do diff. |

Os dois motores exercitaram a interface nas larguras de 320, 390, 768, 1024,
1280 e 1440 px. A verificação cobriu acesso, onboarding, idiomas, caderno,
detalhe de erro, cartões, revisão e progresso. O perfil também foi conferido
em 320 px. A Anotação abre por Enter, contém uma palavra longa e texto em
alfabetos distintos e devolve o foco ao acionador quando fechada por Escape.
A última ação da Visão geral ficou acima do menu inferior ao receber foco.
O gráfico respondeu a mouse, toque e teclado em contextos separados.
O teste conferiu 192 minutos nos sete dias mais recentes e 215 minutos em
30 dias, com uma sessão fora da primeira janela. Confirmou ainda duas
ocorrências da mesma dificuldade devolvidas pela API.

A regressão funcional registrou o tratamento de uma leitura interrompida,
reenvio de anotação e de avaliação, conflito 409, atualização do progresso,
persistência após reinício, revogação 401, expiração e troca de conta. Na
troca de idioma, o teste segurou uma resposta real de alemão, mudou para o
francês fictício e confirmou que a resposta anterior ficou fora do caderno
do idioma ativo. O teste de revisão verificou a redução da animação pedida
pelo navegador. Os pares de contraste foram calculados pelo método sRGB.
[Paleta e valores](../architecture/identidade-visual.md#acentos-complementares).

Os primeiros ensaios revelaram diferenças entre os motores no foco por
clique e em eventos de mouse com toque emulado. O teste final abriu o diálogo
por teclado e usou contextos distintos para testar toque e mouse. Após uma
recusa de conexão no reinício do Compose, a verificação passou a preservar o
frontend durante o reinício e aguardar uma resposta de saúde via proxy antes
de recarregar. Os dois motores passaram com esse procedimento.

## Pendências

O ensaio de WebKit usa Playwright no Windows. A observação em Safari e macOS
requer dispositivos próprios. A demonstração de uma pessoa não foi
cronometrada nesta etapa. Os tempos automatizados medem execução do roteiro
de teste. A validação com leitores de tela segue pendente.

O GitHub informou zero execuções no repositório. A consulta às interfaces de
uso da conta retornou HTTP 404 com a credencial disponível. A cota da conta
ficou sem confirmação, por isso não houve disparo hospedado.
[Cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

Antes da Etapa 05, recomenda-se fazer a demonstração com uma pessoa, validar o
fluxo em Safari real e repetir a navegação com leitor de tela. A entrega da
Etapa 04.1 fornece o ponto de partida visual e funcional para essa revisão.

## Ajuste fino de paleta e estados

Na revisão da Etapa 04.1, a cor saiu do fundo dos atalhos e passou aos ícones.
A ação principal ganhou destaque, com um verde mais leve no painel da fila.
Abas e navegação agora têm traço de seleção. Os campos receberam contorno de
maior contraste. As confirmações e a correção de respostas aparecem em verde,
com seus rótulos. A escala do gráfico foi alinhada às linhas de referência e
as três abas de flashcards passaram a caber na mesma linha em telas estreitas.

O cálculo sRGB verificou 12 pares de texto e elementos de interface nos
tokens atuais. O menor contraste dos contornos medidos foi 3,64:1. Os 13
grupos de verificações da interface passaram novamente em Chrome
158.0.8127.37 e WebKit 26.5 no Windows, nas seis larguras do roteiro. Lint,
formatação, tipagem e build passaram. As capturas abaixo foram feitas no
Chrome com dados fictícios. [Tokens e relações medidas](../architecture/identidade-visual.md#acentos-complementares).

- [Visão geral no desktop](screenshots/etapa-04-1-paleta/dashboard-1440.png) · [Visão geral no celular](screenshots/etapa-04-1-paleta/dashboard-390.png)
- [Seleção e escala do gráfico](screenshots/etapa-04-1-paleta/grafico-interativo-390.png) · [Abas e cartão criado](screenshots/etapa-04-1-paleta/05-flashcards-390.png) · [Resposta incorreta, correção e confirmação](screenshots/etapa-04-1-paleta/04-erro-390.png)
