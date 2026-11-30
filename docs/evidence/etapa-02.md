# Evidências da Etapa 02 — Modelo, isolamento e jornada

**Execução** 30/11/2026 · **Ambiente** Windows x64 build 26300, Docker 29.8.0 com motor Linux AMD64, Compose v5.5.1, PostgreSQL 17.12 e pgvector 0.8.7.

**Base verificada** `b2ed186a409ddb388cb3d208ce0b80195be7c070` em `main`, com 44 arquivos e sem alterações locais. A API do GitHub confirmou o repositório privado `KaiFlame/linguahub`, o workflow ativo e zero execuções no inventário. O volume normal mostrava `app.alembic_version = 0001`, pgvector 0.8.7 e somente a tabela de versão em `app`. A inspeção ocorreu sem mudanças no schema. As migrations de negócio e os testes rodaram em volumes descartáveis. A configuração local recebeu somente a nova credencial de autenticação.

**Implementação verificada** `f498554` (schema e roles), `31ea192` (API) e `60cf8ec` (testes e integração) na branch `feat/etapa-02-data-foundation`. O frontend da Etapa 01 foi preservado.

## Fontes e escopo

A Memória Mestra v1.0, AGENTS, README, relatório e matriz de segurança da Etapa 01, arquitetura, ADRs, código e configurações foram consultados. A memória e o protótipo mantinham os hashes conhecidos no inventário anterior. O guia didático de segurança incluiu os slides 76–81. O guia separado de segmentos e contextos do projeto final não foi localizado. A confirmação formal do contexto **App do aluno** e o Checkpoint 3 continuam pendentes. [Requisitos, processo e KPIs](../requirements/etapa-02.md).

A arquitetura usa os módulos lógicos core, curriculum e learning. São 14 tabelas no schema `app`, das quais oito tabelas pessoais de domínio têm RLS. A identidade e as sessões são acessadas somente por funções autorizadas. Alemão é piloto provisório. A infraestrutura vetorial continua instalada, com busca vetorial e conhecimento externo previstos em etapa posterior. [Modelo, cardinalidades e dicionário](../architecture/modelo-dados.md) · [Contrato da API](../architecture/api.md).

## Verificações

| Comando ou procedimento | Resultado esperado | Resultado observado |
| --- | --- | --- |
| Consulta inicial do catálogo e `python scripts/smoke.py` antes das alterações | Etapa 01 reproduzível, revisão 0001, rede interna e pgvector | Smoke inicial íntegro, incluindo restauração da fixture em 6,24 s. O resultado original de 6,57 s continua no relatório da Etapa 01 |
| `docker compose config --quiet` e `python scripts/smoke.py` sobre o código final | Build e baseline de saúde, pgvector, mínimo privilégio e volume íntegros | Aprovação no Compose final, API via Vite, bloqueio TCP do frontend ao banco e restore da fixture 0001 em 6,25 s. Métrica de regressão da Etapa 01 |
| `python scripts/verify_learning.py` — migrations | Aplicar em banco novo. Voltar a 0001 vazio. Provisionar autenticação de forma idempotente. Preservar fixture da 0001, reverter falha e proteger dados existentes | Aplicação 0001 → 0002 → 0003 pela role migrator. Downgrade vazio OK. Duas execuções de provisionamento preservaram a role. Conflito provocado em 0003 desfez 0002 e 0003, deixando `0001`. Reaplicação preservou a linha da etapa inicial. Downgrade posterior com dados foi bloqueado |
| Mesmo comando — autenticação | Cadastro único, login válido, sessão ausente/inválida/expirada/revogada rejeitada e limite ativo | Duas contas e inscrições persistentes ao repetir a carga fictícia. Duplicata 409. Erros genéricos 401, inclusive para e-mail inexistente. Sexta tentativa bloqueada com 429 no bucket de conta. Senha inválida não apareceu no erro 422 |
| Mesmo comando — autorização e grants | A e B veem os próprios registros. A não lê, altera ou exclui nota de B. Runtime não pode emitir sessão ou ler hashes | API retornou 404 para operações cruzadas. Banco retornou zero linhas no DML cruzado e 42501 em escrita sem identidade/vínculo proibido pelo RLS e acesso a funções protegidas. A role de autenticação não acessou as notas |
| Mesmo comando — integridade e pool | CHECK, NOT NULL, UNIQUE e FKs compostas protegem recursos. Contexto não vaza na mesma conexão | SQLSTATE 23514, 23502, 23505 e 23503 observados nos casos esperados. Baralho de outra conta, tópico de outro idioma e revisão de cartão alheio foram recusados. Identidade ausente após commit e rollback, com o mesmo `pg_backend_pid()` entre A e B |
| Mesmo comando — jornada HTTP | Alterar nota própria, registrar erro e tópico, criar cartão, revisar, atualizar agenda e consultar atividade | A teve nota, dois erros recorrentes, dois cartões, uma revisão e uma sessão manual de 20 min. Soma de sete atividades. B teve dois registros próprios na janela. Duas requisições concorrentes com o mesmo evento devolveram a mesma revisão, com intervalo de três dias; o cartão restante apareceu na fila |
| Mesmo comando — SQL | Executar e obter plano das oito consultas como runtime, na identidade A | Oito planos `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` executados após carregar 1.600 erros sintéticos fora da janela. Houve bitmap pelo índice `errors_owner_language_date_idx` nas consultas de erros e index-only na associação. Fila, histórico e sessões usaram varredura nas tabelas pequenas. Sem medição comparativa de ganho |
| Mesmo comando — auditoria | Dados de login e conteúdo do estudante ausentes dos logs de eventos | Eventos de login, rejeição, limitação, negação e revisão encontrados com request-id e timestamp. E-mail, senha, tokens e o texto de erro da fixture ausentes dos logs consultados |
| Mesmo comando — reinício e restauração | Mesmos dados, histórico, vínculos e fronteiras após reinício e recuperação | Histórico e contagens preservados no reinício. Dump de 136.352 bytes em **0,18 s**. Restore do banco em **6,12 s**, incluindo inicialização. **14,23 s** até iniciar a API restaurada e reconferir histórico, proprietários, políticas RLS e vínculos. As senhas das roles foram recriadas no bootstrap do destino |
| Ruff, mypy, Bandit e pytest do README | Lint/formatação, tipos, SAST e regressões de saúde aprovados | Ruff OK, mypy sem erros nos arquivos verificados, Bandit sem achados no escopo, dois testes pytest aprovados |
| `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build` | Sem regressão do frontend | Comandos aprovados. Build Vite gerado |
| `pip-audit --strict` e `npm audit --audit-level=moderate` | Sem alertas na consulta atual | Nenhuma vulnerabilidade conhecida reportada pelas duas verificações |
| `docker buildx imagetools inspect` e inspeção do `uv.lock` | Linux AMD64 e ARM64 disponíveis. Dependências nativas compatíveis na distribuição | Confirmados manifestos de Node, Python, uv e pgvector e wheels esperadas de Argon2 e CFFI. Execuções reais em macOS Intel, Apple Silicon e Windows 10 continuam pendentes |
| `actionlint`, `git diff --check` e Gitleaks sem rede | Workflow válido e nenhum segredo no histórico revisado | YAML aprovado. Gitleaks sem achados no histórico revisado. Credenciais e fontes privadas excluídas dos arquivos enviados. Runner hospedado fica pendente |

Na implementação foi corrigida a formatação apontada pelo Ruff e a revisão de privilégios motivou uma credencial de autenticação separada. Os dois smoke tests finais passaram. O conflito de migration, as tentativas de vínculo cruzado e o downgrade com dados foram falhas provocadas nos bancos descartáveis para demonstrar o comportamento esperado.

## Árvore atualizada

```text
linguahub/
├── .github/workflows/quality.yaml
├── backend/
│   ├── app/{audit,auth,contracts,curriculum,database,flashcards,learning,main,progress}.py
│   ├── migrations/versions/{0001_restrict_function_execution,0002_core_curriculum,0003_learning}.py
│   ├── tests/{postgres_probe,test_health}.py
│   └── Dockerfile, alembic.ini, pyproject.toml, uv.lock
├── data/curriculum/README.md
├── docs/
│   ├── architecture/{ambiente,api,consultas,modelo-dados}.md
│   ├── decisions/{0001-monolito-e-compose,0002-roles-e-migracoes,0003-autenticacao-local,0004-integridade-aprendizagem}.md
│   ├── evidence/{etapa-01,etapa-02}.md
│   ├── reference/README.md
│   ├── requirements/etapa-02.md
│   └── security/{20-questoes,autorizacao-rls}.md
├── extension/README.md
├── frontend/  (página técnica e configuração da Etapa 01)
├── scripts/
│   ├── database/{01-bootstrap,02-provision-auth}.sql
│   └── {db_archive,demo_data,provision_auth,setup_env,smoke,verify_learning}.py
└── compose.yaml, .env.example, .editorconfig, .gitattributes, .gitignore, AGENTS.md, README.md
```

## Limites e recomendação

O PostgreSQL fica na rede interna. O desenvolvimento usa HTTP no loopback.
TLS, retenção, expurgo de sessões, proteção operacional de backups, exclusão de
conta e decisão de hospedagem são pendências para trabalhar com dados reais.
A liberação remota também exige revisar limite na borda, enumeração e renovação
de sessões. A restauração da fixture preservou sessões válidas para demonstrar
a API. Uma recuperação em operação deve invalidar sessões anteriores. Nenhum
serviço oneroso ou deploy foi introduzido. [Controles e riscos](../security/20-questoes.md).

A etapa está apta a seguir tecnicamente para a Etapa 03. Apresente primeiro no
Checkpoint 3 a chave composta, a jornada, os planos e o teste de restauração.
A próxima evolução pode ampliar a jornada e construir a interface depois de
confirmar o recorte. Curadoria, avaliação pedagógica e integração externa
dependem de decisão própria. [Comandos de execução](../../README.md).
