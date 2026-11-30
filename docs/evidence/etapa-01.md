# Relatório de execução — Etapa 01

**Data** 30/11/2026 · **Projeto** LinguaHub · **Disciplina** Tratamento e Armazenamento da Informação, FACAMP

## Entrega

A pasta de trabalho estava vazia, sem Git, README, AGENTS ou código de aplicação.
Foi inicializada a branch `main` e criado o destino privado `KaiFlame/linguahub`.
A fundação contém uma página React de saúde, uma rota FastAPI que consulta o
PostgreSQL com a credencial de runtime e uma revisão Alembic de infraestrutura.
A extensão, o currículo, as entidades de negócio, a coleta de dados pessoais e
o processamento de IA pertencem a etapas futuras.

Foram consultados a Memória Mestra v1.0, o protótipo conceitual e o material
de segurança do projeto final. Os duplicados da memória e do protótipo tinham
SHA-256 idêntico aos respectivos originais. Os arquivos de referência ficam
na pasta local ignorada pelo Git. O guia específico de segmentos e contextos
citado na memória não foi localizado. Os requisitos de segurança vieram
diretamente dos slides 76–81 do material encontrado.

## Inventário e versões

| Item | Observação |
| --- | --- |
| Sistema de teste | Windows x64, build 26300, com WSL 2 e motor Linux do Docker Desktop |
| Hardware | Intel Core i9-14900KF, 32 processadores lógicos, cerca de 31,8 GiB de RAM, RTX 4070 SUPER com 12.282 MiB e cerca de 164 GiB livres em C: no inventário |
| Ferramentas no host | Git 2.46.2.windows.1, Docker Engine 29.8.0, Compose v5.5.1, Python 3.11.9, Node 22.14.0 e npm 11.3.0 |
| Ferramentas inicialmente ausentes do PATH | uv, Gitleaks, GitHub CLI e Python Launcher. Foi instalado uv 0.13.10 em ambiente ignorado do projeto. Gitleaks rodou por imagem, e o GitHub usou a credencial existente do Git Credential Manager |
| Motor Docker e rede | Motor inicialmente parado. O Docker Desktop já instalado iniciou com sucesso. O terminal isolado bloqueava DNS, pipe do Docker e credenciais. Os comandos autorizados que precisavam desses recursos rodaram com a elevação do terminal Codex |
| Portas do inventário | Nenhum listener observado em 5173, 8000, 5432 e 11434 no início. A inicialização com 5173 e 8000 no loopback foi confirmada |
| Imagens de aplicação | Python 3.11.18 e Node 22.23.5 com npm 10.9.9, bases Debian Bookworm slim. Os manifestos também incluem Linux ARM64 |
| Banco | PostgreSQL 17.12 e pgvector 0.8.7, digest multiarch fixado |
| Backend | FastAPI 0.165.0, Pydantic 2.14.4, Pydantic Settings 2.16.3, SQLAlchemy 2.1.9, Psycopg 3.3.9, Alembic 1.20.1 e Uvicorn 0.55.0 |
| Frontend | React 19.3.1, Vite 8.4.0 e TypeScript 6.0.3 |
| Verificações | Ruff 0.17.6, pytest 9.2.0, mypy 2.4.1, Bandit 1.9.4, pip-audit 2.10.1, ESLint 10.16.0, Prettier 3.10.1, Gitleaks 8.30.1 e actionlint 1.7.12 |

## Comandos e resultados observados

| Verificação | Procedimento executado | Resultado observado |
| --- | --- | --- |
| Compose | `python scripts/setup_env.py`, `docker compose config --quiet`, `docker compose up -d --build --wait` e `docker compose ps` | Configuração válida. Build e início de frontend, backend e PostgreSQL, todos saudáveis. Portas do host em 127.0.0.1 e sem publicação do banco |
| Alembic | `docker compose run --rm migrate`, repetido também em um projeto de teste | Revisão `0001` aplicada pelo migrador. A segunda execução manteve a mesma revisão |
| API e navegador | `python scripts/smoke.py` para HTTP e proxy. Chrome headless 158.0.8127.37 com Playwright para renderização e reação à interrupção real do banco | Página carregada em viewport de 390 px sem rolagem horizontal nem exceções JavaScript. HTTP 200 → 503 → 200, com o estado correspondente na página |
| pgvector | Smoke com uma linha fictícia e distância L2 de `[3,4]` a `[0,0]` | Distância 5 confirmada usando a role de runtime |
| Persistência | O smoke executou `docker compose down`, recriou os serviços e consultou a mesma linha no volume nomeado | Conteúdo, contagem e distância vetorial preservados |
| Permissões e rede | Smoke verificou flags das roles, tentou DDL e leitura do histórico de migrações com a conta runtime, usou senha de outra role e tentou TCP do frontend à porta do banco | Sem flags administrativas, DDL e leitura rejeitados com SQLSTATE 42501, senha incorreta recusada e banco inalcançável pelo frontend |
| Backup e restauração | Smoke executou `pg_dump` e `pg_restore` por `scripts/db_archive.py`, com outro projeto Compose e volume próprio | Dump de 5.328 bytes em 0,26 s. Restauração em 6,57 s, incluída a partida do destino. A mesma linha, contagem, distância e leitura pela role runtime foram confirmadas |
| Python | `uv lock`, `uv sync --locked`, comandos Ruff, mypy, Bandit e pytest do README | Instalação reproduzível. Ruff e mypy sem problemas, Bandit sem achados no escopo e 2 testes passaram |
| Frontend | `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck` e `npm run build` | Lint, formatação, tipos e build Vite aprovados |
| Dependências | `pip-audit --strict` e `npm audit --audit-level=moderate` | Nenhuma vulnerabilidade conhecida reportada pelas duas verificações na data |
| Segredos | `git check-ignore`, revisão do índice e Gitleaks sobre snapshot exclusivo dos arquivos staged, sem rede | `.env` e originais acadêmicos excluídos. Gitleaks sem achados e nenhuma das três senhas locais encontrada no índice |
| Workflow | `actionlint` no YAML, com arquivo montado somente leitura e sem rede | Validação local aprovada. Runner hospedado ainda não exercitado |
| Portabilidade | `docker buildx imagetools inspect` para Python, Node, uv, pgvector e Gitleaks. Inspeção dos lockfiles | Manifestos Linux AMD64 e ARM64. O npm contém bindings para Linux e macOS nas duas arquiteturas e Windows x64. O lock Python inclui wheels pertinentes |

Os testes iniciais encontraram a declaração de tipo CSS ausente no frontend,
um teste que esperava SQLSTATE na mensagem de falha de conexão do cliente
`psql` e uma asserção frágil baseada em código de erro DNS. A tipagem foi
corrigida com `vite/client`. O smoke passou a verificar a rejeição explícita da
senha e o bloqueio TCP no endereço real do banco. As verificações corrigidas
passaram. O cliente HTTP de testes foi atualizado para eliminar um aviso de
depreciação do Starlette.

## Árvore final de arquivos versionáveis

```text
linguahub/
├── .editorconfig
├── .env.example
├── .gitattributes
├── .github/workflows/quality.yaml
├── .gitignore
├── AGENTS.md
├── README.md
├── compose.yaml
├── backend/
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── app/
│   │   ├── __init__.py
│   │   ├── database.py
│   │   └── main.py
│   ├── migrations/
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/0001_restrict_function_execution.py
│   ├── pyproject.toml
│   ├── tests/test_health.py
│   └── uv.lock
├── data/curriculum/README.md
├── docs/
│   ├── architecture/ambiente.md
│   ├── decisions/0001-monolito-e-compose.md
│   ├── decisions/0002-roles-e-migracoes.md
│   ├── evidence/etapa-01.md
│   ├── reference/README.md
│   └── security/20-questoes.md
├── extension/README.md
├── frontend/
│   ├── .dockerignore
│   ├── .prettierignore
│   ├── .prettierrc.json
│   ├── Dockerfile
│   ├── eslint.config.js
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── src/main.tsx
│   ├── src/styles.css
│   ├── tsconfig.json
│   └── vite.config.ts
└── scripts/
    ├── database/01-bootstrap.sql
    ├── db_archive.py
    ├── setup_env.py
    └── smoke.py
```

## Decisões, limites e passagem de etapa

- Compose, dois lockfiles e digests multiarch ficaram como base reprodutível.
  O [ADR 0001](../decisions/0001-monolito-e-compose.md) descreve a escolha do
  monólito modular local-first e a possibilidade de inferência separada.
- O [ADR 0002](../decisions/0002-roles-e-migracoes.md) registra SCRAM, roles
  distintas, privilégio mínimo, concessões por objeto, schema de extensões e
  restauração isolada. A [matriz de segurança](../security/20-questoes.md)
  cobre as 20 questões e explicita os controles pendentes de dados reais.
- Os testes foram executados no host Windows x64 e em containers Linux AMD64.
  Faltam execuções reais no macOS Intel, Apple Silicon e Windows 10, incluindo
  o fluxo de edição com Compose Watch. O YAML da CI passou na validação local e o workflow está
  configurada para pull requests e execução manual dentro da cota.
- A execução principal requer `python scripts/setup_env.py`,
  `docker compose config --quiet`, `docker compose up -d --build --wait` e
  `docker compose run --rm migrate`. O encerramento testado com
  `docker compose down` preserva o volume. Consulte o [README](../../README.md).
- Nenhum serviço pago, cobrança, runner contratado, deploy, modelo, corpus ou
  dependência de GPU integra a entrega. A hospedagem definitiva e a confirmação
  do contexto acadêmico com o professor permanecem sob decisão do responsável.
- Na Etapa 02, priorizar modelagem relacional mínima, autenticação e autorização
  por proprietário, com dois estudantes fictícios e uma jornada vertical
  antes de ampliar currículo, extensão ou IA.
