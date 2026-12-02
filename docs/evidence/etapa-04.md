# Etapa 04 — Front-end funcional do LinguaHub

Em 2 de dezembro de 2026, a jornada de aprendizagem foi validada no Chrome com
React, FastAPI e PostgreSQL em um projeto Compose descartável. A entrega
corresponde à macroetapa 8 e fornece evidências para o Checkpoint 4. A avaliação
formal do professor segue pendente.

## Versão de referência e materiais

A branch `feat/etapa-04-frontend` parte de `c7e445a`, versão mais recente
verificada de `feat/etapa-03-backend`. Os commits `735d6b4` e `ec99d6f` constam
no histórico. Foram consultados a Memória Mestra, o protótipo HTML, as evidências
da Etapa 03, os contratos da API, o modelo de dados, as regras do MVP e o
material de segurança. O guia acadêmico separado, sobre segmentos e contextos,
continuou indisponível. A direção visual usa o esboço disponível e os códigos
de cor da solicitação. A segunda imagem de referência não estava disponível.
[Referências locais](../reference/README.md) · [Etapa 03](etapa-03.md).

## Telas e contratos

| Tela | Funcionalidade observável | Recursos API sob `/api` |
| --- | --- | --- |
| Acesso e perfil | Cadastro, login, logout, sessão expirada e nova autenticação após recarga | `/auth/register`, `/auth/login`, `/auth/logout`, `/me` |
| Meus idiomas | Inscrição, nível autodeclarado, objetivo, catálogo, currículo, tópicos e pré-requisitos, cinco dimensões de competência | `/languages`, `/study-languages`, `/topics`, `/competencies` |
| Caderno e dificuldades | Busca, filtros, anotações editáveis, classificação manual de erros, vínculo com tópicos e criação de cartão a partir de registros | `/notes`, `/errors` e sub-recursos, `/topics`, `/progress` |
| Flashcards | Baralhos, cartões vinculados a notas ou erros, fila, histórico, revelação pelo teclado e envio da avaliação | `/decks`, `/flashcards`, `/review-queue`, `/reviews`, `/flashcards/{flashcard_id}/reviews` |
| Visão geral | Objetivo do idioma, dificuldades, fila, tempo, atividade recente e atalhos | `/progress`, `/notes`, `/errors`, `/flashcards`, `/review-queue`, `/reviews`, `/study-sessions` |
| Progresso | Filtros por período e idioma, tópicos, recorrências, sessões manuais, modalidades, origens e avaliações | `/progress`, `/study-sessions`, `/reviews` |

O idioma piloto é alemão. Os tópicos são ilustrativos e o nível é autodeclarado.
As contagens descrevem registros reais da conta e o servidor calcula a próxima
revisão. O usuário pode registrar uma sessão externa ou manter a modalidade
como não especificada. [Contrato HTTP](../architecture/api.md) · [Modelo de dados](../architecture/modelo-dados.md).

## Identidade e arquivos

Rose Quartz Evening é a identidade institucional vigente. Branco e creme formam
as superfícies de estudo, bordô marca a navegação ativa e o vermelho orienta as
ações. A ilustração original de livro e balão de fala foi desenhada em SVG. O
layout oferece menu lateral em telas largas e navegação inferior em telas
estreitas. Tokens, ícones, campos, modais, mensagens, estados vazios, foco e
movimento reduzido estão documentados. [Identidade visual](../architecture/identidade-visual.md).

- `frontend/src/App.tsx`, `main.tsx` e `frontend/index.html` montam a aplicação e protegem o espaço de estudo.
- `frontend/src/layouts/`, `components/`, `features/` e `styles/` concentram layout, telas e estilos. `services/`, `hooks/` e `types/` concentram HTTP, ciclo de consultas, contratos e identidade dos idiomas.
- `frontend/package.json` e `package-lock.json` fixam Lucide React 1.86.0. A aplicação preserva React 19.3.1, Vite 8.4.0, TypeScript 6.0.3 e a imagem Node 22.23.5.
- `scripts/verify_frontend.py` e `verify_frontend.cjs` provisionam a jornada e as capturas. `scripts/smoke.py` verifica o novo módulo de entrada e preserva os testes de infraestrutura.
- `README.md`, `docs/architecture/ambiente.md`, `docs/architecture/identidade-visual.md` e `docs/security/20-questoes.md` detalham execução, design e controles.

## Execução e resultados

Ambiente observado em 2 de dezembro de 2026. Windows 11 x64, build 26300,
Chrome 158.0.8127.37, Playwright 1.62.1, Docker Engine 29.8.0 `linux/amd64`,
Compose 5.5.1, Python 3.11.9 e Node 22.14.0 no host. O stack executou as imagens
fixadas pelo repositório e aplicou Alembic até `0004`. A referência dos testes
é a branch da Etapa 04 com base em `c7e445a`. Cada script criou projetos com
portas dinâmicas e dados fictícios.

| Comando executado | Resultado esperado | Resultado observado |
| --- | --- | --- |
| `docker compose config --quiet` | Validar a resolução do Compose sem imprimir credenciais | Passou. |
| `python scripts/verify_frontend.py` | Jornada no Chromium com dados persistidos, estados de erro e capturas | Passou. 11 verificações e 11 capturas. A parte automatizada do onboarding ao progresso levou 2,586 s nessa execução. |
| `python scripts/smoke.py` | Validar proxy, rede, credenciais, pgvector, persistência e recuperação | Passou. Backup fictício de 5.428 bytes em 0,26 s e restore em 6,50 s com inicialização. |
| `python scripts/verify_learning.py` | Exercitar migrações, duas contas, RLS, integridade, consultas e recuperação do schema de negócio | Passou. Dump fictício de 144.421 bytes em 0,25 s, restore do banco em 6,34 s e verificação da API restaurada com RLS em 15,30 s. |
| `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build` em `frontend/` | Lint, formato, tipos e build | Passaram. Vite gerou os artefatos de produção. |
| Ruff, mypy, pytest e Bandit de `backend/.venv/Scripts/` | Formato, lint, tipos, testes e análise estática | Passaram. 12 testes de backend. Ruff e mypy também verificaram os scripts aplicáveis. |
| `npm audit --audit-level=moderate` e `backend/.venv/Scripts/pip-audit.exe --strict` | Consultar as bases de vulnerabilidades das dependências | Nenhuma vulnerabilidade conhecida apontada pelas bases na execução. |
| Gitleaks 8.30.1 e comparação local com `.env` | Detectar segredos nas alterações preparadas para commit | Nenhum achado do Gitleaks. Os quatro valores de senha do `.env` local estavam ausentes do diff. |

O teste no Chrome registrou cadastro, login, edição do nível e currículo,
criação e edição de nota, erro com tópico, cartão vinculado, revelação com Enter,
revisão, conflito HTTP 409 ao tentar excluir baralho ocupado e sessão externa
refletida no progresso. Para testar a retomada, perdeu deliberadamente no
navegador a resposta de uma nota e de uma avaliação que o servidor já havia
processado. A mesma chave ou evento foi aceito sem duplicação. Outro teste
interrompeu o transporte da consulta de progresso e confirmou nova tentativa.
Reiniciou o banco e a API e conferiu a nota após novo login. Confirmou ainda
revogação com 401, logout, ausência da nota em segunda conta e expiração com
avanço do relógio do navegador. Os ensaios iniciais identificaram rótulos de
seletores que incluíam as opções no nome acessível e uma limitação do contexto
Playwright implícito. A execução registrada já usa os rótulos corrigidos e um
contexto de navegador explícito.

## Capturas

As imagens são capturas do Chrome conectado ao Compose, com dados fictícios
identificados na aplicação. A Visão geral foi verificada sem rolagem horizontal
em 390, 768, 1280 e 1440 px.

| Tela | Captura |
| --- | --- |
| Entrada | [1280 px](screenshots/etapa-04/01-entrada-1280.png) |
| Visão geral | [390 px](screenshots/etapa-04/dashboard-390.png) · [768 px](screenshots/etapa-04/dashboard-768.png) · [1280 px](screenshots/etapa-04/dashboard-1280.png) · [1440 px](screenshots/etapa-04/dashboard-1440.png) |
| Idiomas e currículo | [1440 px](screenshots/etapa-04/02-idiomas-1440.png) |
| Caderno | [1440 px](screenshots/etapa-04/03-caderno-1440.png) |
| Dificuldade e tópico | [1440 px](screenshots/etapa-04/04-erro-1440.png) |
| Flashcards | [1440 px](screenshots/etapa-04/05-flashcards-1440.png) |
| Revisão | [1440 px](screenshots/etapa-04/06-revisao-1440.png) |
| Progresso | [1440 px](screenshots/etapa-04/07-progresso-1440.png) |

## Demonstração em até três minutos

Siga a [primeira execução do README](../../README.md#primeira-execução) e prepare
as duas contas fictícias com `python scripts/demo_data.py` em um ambiente local
de demonstração. Abra `http://127.0.0.1:5173/?demonstracao=1`, entre com uma
dessas contas e selecione alemão. Registre a dificuldade `Ich fahre mit den
Zug.` e a correção `Ich fahre mit dem Zug.`. Associe **Uso de mit com dativo**,
crie o cartão, revele a resposta, avalie e confira a revisão em **Progresso**.
O teste automatizado cria sua própria massa, com credenciais temporárias, e
remove o volume descartável ao terminar. [Execução do teste](../../README.md#verificações).

## Controles e pendências

A API mantém autenticação, autorização por proprietário e RLS. O navegador
guarda o Bearer somente em memória, cancela consultas ao encerrar a sessão e
descarta as telas privadas quando a conta muda. A camada HTTP trata 204, 401,
409, validação e indisponibilidade. O cabeçalho de diagnóstico `X-Request-ID`
acompanha erros da API quando disponível. A rede do PostgreSQL segue interna.
O desenvolvimento permanece em HTTP no loopback. [Matriz de segurança](../security/20-questoes.md).

O ensaio real usou Windows 11 e Chromium. macOS Intel, Apple Silicon, Windows
10 e Safari ainda precisam de execução própria. Os pares de contraste centrais
foram verificados e o teclado foi usado na revisão. Uma auditoria completa com
leitores de tela segue pendente. Em 2 de dezembro de 2026, a API do GitHub
retornou zero execuções de Actions no repositório. O workflow hospeda a
validação em pull request para `main` ou sob acionamento manual.

Para a Etapa 05, valide o roteiro com o professor e repita a jornada em um Mac
e com tecnologia assistiva. Use os resultados para priorizar os ajustes do MVP
antes de incorporar serviços de IA ou integrações externas.
