# Evidências da Etapa 03 — Back-end do MVP

**Data** 30/11/2026 · **Base validada** `312a478558bb87e3c677b759ec97e7e5226fc45e` · **Branch** `feat/etapa-03-backend`

**Implementação verificada** `735d6b4` para contratos HTTP e `ec99d6f` para a consolidação funcional e a revisão do banco. A base veio da Etapa 02 publicada, com árvore limpa. A `main` permaneceu no commit de referência da Etapa 01.

**Ambiente** Windows x64, Docker Engine 29.8.0 com motor Linux AMD64, PostgreSQL 17.12 e pgvector 0.8.7. As verificações usaram projetos Compose descartáveis. O volume local de trabalho ficou fora das migrations de negócio desta etapa. Compose, frontend, lockfiles e revisões 0001–0003 foram mantidos. A documentação consultada incluiu Memória Mestra v1.0, AGENTS, README, evidências 01/02, protótipo e material acadêmico disponível. O guia separado de segmentos e contextos continua não localizado.

## Inventário e entregas

| Módulo | Estado na Etapa 02 | Consolidação na Etapa 03 |
| --- | --- | --- |
| Conta e perfil | Cadastro, login, logout, sessão e perfil funcionais | Contrato de erros uniforme com campo `code`, mantendo `detail`; autenticação preservada |
| Idiomas | Catálogo, inscrição, nível e objetivo funcionalmente consultáveis | Edição local de meta e nível autodeclarado, sem alterar a data de inscrição |
| Currículo | Tópicos e pré-requisitos existentes; catálogo de competências ausente | Cinco dimensões de competência disponíveis para leitura |
| Caderno | CRUD básico funcional | Busca literal por texto e idioma, paginação validada e reenvio de criação |
| Erros | Registro, associação e recorrência existentes | Detalhe, reclassificação, retirada de tópico e filtros de classificação, origem, tópico e período |
| Baralhos e cartões | Criação, consulta pontual de cartão e origem | Renomear e excluir baralho vazio, listar e editar cartões, mover por idioma/dono e excluir cartão sem revisão |
| Revisão | Agenda, histórico, vencimento e idempotência funcionais | Testes da regra em sete casos e concorrência mantida |
| Sessões | Criação e listagem manual básica | Modalidade explícita, filtros e reenvio sem duplicar sessão |
| Progresso | Indicadores por tópico, origem e período | Uma instrução SQL reúne agregados sem mudança nos conceitos de atividade e nível |

[Endpoints e estados do React](../architecture/api.md) · [Regras do MVP](../requirements/regras-mvp.md) · [Modelo e revisão 0004](../architecture/modelo-dados.md)

## Arquivos e decisões

- `backend/app/` contém alterações em `auth.py`, `contracts.py`, `curriculum.py`, `flashcards.py`, `learning.py`, `main.py` e `progress.py`, além de `idempotency.py`. Foram mantidos a sessão Bearer, os filtros de proprietário e o contexto transacional. Erros de relação e unicidade são devolvidos como conflitos genéricos. O resumo agrega uma visão consistente em uma única consulta composta com SQLAlchemy.
- `backend/migrations/versions/0004_complete_mvp.py` acrescenta duas tabelas, coluna de modalidade para sessões, dois índices e grants seletivos. As criações retomáveis guardam a referência e o hash da entrada validada, com PK por dono, operação e chave. A remoção de um recurso preserva o registro necessário para interceptar reenvios. O downgrade protege chaves e modalidades já gravadas. [RLS e roles](../security/autorizacao-rls.md) · [INSERT e concorrência no PostgreSQL](https://www.postgresql.org/docs/17/sql-insert.html)
- `backend/tests/{postgres_probe,test_health,test_mvp_contracts}.py` e `scripts/{backend_mvp_checks,demo_data,verify_learning}.py` estendem o teste pela API e pelo banco real. A carga anterior compara-se como `unspecified`, sem inferência de origem interna ou externa. A suíte existente continua sendo chamada no workflow.
- Foram atualizados `README.md`, a API, consultas, modelo de dados e documentos de segurança. As regras da etapa ficaram em `docs/requirements/regras-mvp.md`. A matriz continua com as 20 questões do professor. [Matriz atualizada](../security/20-questoes.md)

## Validação executada

| Procedimento | Resultado observado |
| --- | --- |
| `python scripts/smoke.py` e `python scripts/verify_learning.py` antes de alterar a base | A Etapa 02 reproduziu saúde, jornada, RLS e recuperação em PostgreSQL real |
| `docker compose config --quiet` e `python scripts/smoke.py` no código final | Saúde direta e via Vite, pgvector, roles, rede privada, persistência e restore da revisão 0001 aprovados. Restore de referência em 6,21 s |
| `python scripts/verify_learning.py`, revisão 0004 | Instalação em volume vazio, reversão em banco sem dados, rollback de falha de DDL e evolução de 0001/0003 confirmados. Sessão anterior de 13 min manteve duração e recebeu `unspecified`. Downgrade com dados novos retornou erro |
| Mesmo comando, jornada e concorrência | Autenticar → selecionar idioma → registrar erro → criar flashcard → revisar → consultar progresso. Reenvios concorrentes de nota geraram uma linha. Mesma chave foi exercitada nas seis criações e reutilizada entre contas independentes. Chave com corpo diferente retornou 409 e reenvio após exclusão retornou 404 |
| Mesmo comando, permissões | Novo catálogo somente leitura. Acesso cruzado aos novos recursos retornou 404. O banco protegeu chaves privadas por RLS e a reutilização de conexão manteve o isolamento. Exclusões incompatíveis com vínculos e histórico retornaram 409. Tentativa de mover cartão para baralho alheio retornou 404 |
| Mesmo comando, SQL | 13 planos `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` sob a role runtime, com 1.600 erros históricos fictícios. O histórico filtrado usou `errors_owner_language_date_idx`. Os planos do caderno, dos cartões por baralho e das sessões observaram varredura sequencial na fixture pequena. Nenhum ganho de desempenho foi quantificado |
| Mesmo comando, backup/restore | Dump de 144.390 bytes gerado em **0,18 s**. Restore do banco em **6,11 s**. Em **14,06 s**, API, RLS, histórico e reenvio após exclusão ou recriação da stack haviam sido verificados no destino |
| Ruff, mypy, pytest e Bandit | Ruff e formatação aprovados. mypy sem erros. **12 testes pytest aprovados**. Bandit sem achados na versão final |
| OpenAPI e frontend | OpenAPI 0.3.0 com 25 caminhos, seis POSTs com `Idempotency-Key` e erros JSON. `npm ci`, lint, formatação, tipagem e build Vite aprovados |
| Auditorias e Git | `pip-audit --strict` e `npm audit --audit-level=moderate` sem vulnerabilidades conhecidas reportadas. Gitleaks no histórico revisado e `git diff --check` sem achados. Credenciais e fontes privadas mantidas fora do Git |
| GitHub Actions | Workflow ativo em repositório privado, YAML aprovado com actionlint e zero execuções hospedadas no inventário. A execução de integração ampliada foi local |

O mypy apontou inicialmente uma constante de fixture sem tipo específico para
o filtro textual. Foi substituída pela constante de origem com tipo concreto.
O Bandit sinalizou a montagem textual de duas consultas estáticas. O histórico
passou a usar uma consulta parametrizada compartilhada e o resumo passou a usar
a composição de subconsultas do SQLAlchemy. As verificações finais passaram
com as regras originais do Bandit ativas. O Gitleaks sinalizou um UUID literal no exemplo de cabeçalho. O exemplo passou a usar um marcador, e a varredura foi repetida sem exceção para a regra.

## Integração, limites e próxima etapa

No React, use caminhos relativos `/api` pelo proxy Vite, o campo `code` nos erros
e o `X-Request-ID` para diagnóstico. Trate lista vazia, resposta 204, sessão
expirada e serviço indisponível como estados distintos. Mantenha o Bearer em
memória no cliente local e preserve a chave ou o identificador de evento em
reenvios da mesma intenção. [Contrato e exemplos](../architecture/api.md)

A operação permanece local. TLS, retenção das chaves de reenvio e preparação para
dados reais continuam pendentes. O runtime hospedado do GitHub Actions, macOS
Intel/Apple Silicon e Windows 10 ainda precisam de execução real. Nenhum serviço
pago foi contratado.

**Conclusão** O back-end demonstrado está apto para integração local com React
na Etapa 04. Submeta o modelo e as evidências ao Checkpoint 3 para confirmar o
recorte acadêmico. A próxima integração pode começar pela jornada já exercitada,
incluindo os estados de erro, vazio e sessão vencida. [Como executar](../../README.md)
