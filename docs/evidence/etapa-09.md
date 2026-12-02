# Etapa 09 — Auditoria e validação integrada

**Data** — 02/12/2026. **Código auditado** — `53ff3cc` da branch
`codex/etapa-08-escrita`, descendente de `8af1cc2`. **Entrega** —
`codex/etapa-09-final`, criada desse HEAD. A revisão final pode ser identificada
por `git rev-parse --short codex/etapa-09-final`. A nota não rastreada das
Etapas 04 e 04.1 já existia e ficou fora da entrega.

## Inventário e revisão dirigida

Foram conferidos migrations `0001` a `0007`, lockfiles, Docker Compose,
contratos HTTP, código e evidências das Etapas 01 a 08, incluindo 04.1.
O schema possui 25 tabelas de aplicação e 13 com RLS. O piloto tem 25 tópicos
de alemão, 25 documentos didáticos com proveniência e vetores de 1.024
dimensões no ensaio com Ollama. O material de segurança do professor foi
consultado localmente. O guia e o template oficiais não estavam no checkout
consultado. A Memória Mestra foi atualizada em seu arquivo local ignorado.

A revisão examinou autorização antes de consultar a IA, contexto transacional
da role de runtime, limpeza do estado privado, deduplicação, validação das
citações, tratamento de HTTP 503 e fluxos das duas etapas mais recentes.
Nenhum defeito crítico foi reproduzido nos cenários auditados. A entrega
altera somente documentação. O backend, o schema e as dependências permanecem
nos mesmos commits auditados.

## Testes finais observados

Execução no Windows com Docker Desktop e containers Linux, Docker Compose
v5.5.1 e bases fictícias em projetos descartáveis. O navegador foi Chromium
158.0.8127.37. O RAG usou os pesos locais da Etapa 05
`qwen3-embedding:0.6b-q8_0` e `qwen3:4b` no Ollama 0.40.19.

| Comando ou ferramenta | Resultado esperado | Resultado observado |
| --- | --- | --- |
| `docker compose config --quiet` na base e com `compose.rag.yaml`; `python scripts/smoke.py` | Compose válido, proxy saudável, banco interno, pgvector e persistência | Ambos os Compose válidos. API direta e via proxy, roles, DDL negado, credencial rejeitada e rede interna validados. A fixture de infraestrutura na revisão 0001 teve dump de 5.428 bytes em 0,23 s e recuperação de 6,53 s. |
| `python scripts/verify_learning.py` | Migrations, contas isoladas, fluxo do MVP, integridade e restauração | Passou em banco novo, evolução a partir de 0001 e 0003, rollback de DDL e reversão vazia. Cadastro, login, expiração, revogação, limites, filtros, concorrência de revisão, duplicação, RLS e reaproveitamento da conexão passaram. Executou 13 planos de consulta. Dump do schema atual com fixture de aprendizagem de 174.814 bytes em 0,24 s, restore do banco de 6,34 s e recuperação até API e RLS verificadas de 15,21 s. |
| `python scripts/verify_frontend.py` | Fluxo integrado e UI responsiva | Passaram 13 grupos de verificações, incluindo seis larguras de 320 a 1440 px, teclado e foco, 409, subida após falha de rede, reenvios, 401, troca de conta, troca de idioma com resposta tardia e persistência após reinício. Jornada automatizada de 5,223 s. |
| `python scripts/verify_adaptive.py` | Currículo estável e controle de dados de aprendizagem | Reimportação preservou 25 tópicos e IDs. Dois perfis receberam recomendações distintas. Tentativas concorrentes, desbloqueio de pré-requisito, correção, exclusão e desativação da memória passaram. Restore com memória, tentativas e RLS conferidos em 16,64 s. |
| `python -X utf8 scripts/verify_rag.py --models` | Corpus e vetores idempotentes, resposta real, rejeição defensiva e recuperação do acervo | Com dois estudantes, passou a checagem de contexto privado, limites, evidência insuficiente e descarte de um trecho com instrução de controle. Citação `cas_07` confirmada. O snapshot de 25 documentos, trechos e vetores coincidiu após restore em 6,58 s. |
| `python -X utf8 scripts/verify_companion.py` | Consulta real, confirmação e gravação uma vez | Validadas colagem, resposta com fonte, flashcard com reenvio, operações manuais no 503, diagnóstico confirmado, troca de conta e link externo sem credenciais. A persistência e a negativa à segunda conta foram verificadas. |
| `python -X utf8 scripts/verify_writing.py` | Revisão real com referências e gravação confirmada | Sugestões de dativo e verbo em oração com *weil* obtidas com referências. Passaram confirmação, idempotência, gravação manual no 503, largura de 320 px, limites, rejeição de instrução de controle e isolamento entre contas. |
| Ruff, mypy, pytest e Bandit | Estilo, tipos, testes e análise estática | Ruff lint e formato aprovados em 50 arquivos. mypy validou 36 arquivos. pytest registrou 27 testes aprovados em 1,55 s. Bandit terminou com código 0. |
| ESLint, Prettier e build | Lint, formato, tipos e artefato Vite | Aprovados. O build executou `tsc --noEmit` e Vite 8.4.0 e concluiu em 1,01 s na etapa de empacotamento. |
| Gitleaks 8.30.1, `pip-audit` e `npm audit` | Sem descobertas nas bases de verificação consultadas | Gitleaks passou em 24 commits do histórico anterior à entrega e no diff preparado para o commit final. As duas auditorias de dependências não reportaram vulnerabilidades conhecidas na execução. |

Os ensaios de recuperação têm fixtures e pontos de parada distintos. Seus
tempos são observações de laboratório e não estabelecem RTO ou RPO. O
`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` observou `Bitmap Index Scan`
em `errors_owner_language_date_idx` para erros por tópico e recorrências.
Para revisões e cartões a vencer, a fixture pequena levou a `Seq Scan`.

### Recuperação e geração locais

| Medida | Busca textual | Busca vetorial |
| --- | ---: | ---: |
| Casos relevantes encontrados no top 4 | 10/10 | 10/10 |
| Recall@4 | 1,00 | 1,00 |
| MRR@4 | 0,95 | 1,00 |
| Casos fora do escopo sem candidatos | 0/2 | 2/2 |
| Mediana de recuperação nesta execução | 1,4 ms | 65,4 ms |

Para a pergunta sobre `mit dem Zug`, o tutor recuperou a fonte em 70,9 ms e
gerou a resposta em 19,10 s. No texto `Ich fahre mit den Zug. Ich lerne
Deutsch, weil ich möchte in Deutschland studieren.`, o laboratório sugeriu
`Ich fahre mit dem Zug. Ich lerne Deutsch, weil ich in Deutschland studieren
möchte.` e mediu 157,5 ms de recuperação e 27,99 s de geração.
São duas observações pontuais
em casos controlados. As 12 consultas de recuperação são uma fixture
curada, com dez casos relevantes e dois fora do escopo. As verificações
demonstram aderência aos casos previstos e rastreabilidade das fontes.
Uma avaliação pedagógica com estudantes permanece pendente.

## Decisões de execução e pendências

- `scripts/verify_rag.py --models` e `scripts/verify_adaptive.py` reutilizam
  a validação de currículo da Etapa 05. Por isso o script curricular isolado
  e os benchmarks extensos de geração não foram repetidos.
- Logs e novas capturas automatizadas ficam em `docs/evidence/local/`, fora
  do Git. O [relatório geral](../RELATORIO_FINAL_LINGUAHUB.md) referencia
  capturas reais já versionadas. WebKit em Windows tem evidência histórica.
  Safari/macOS real e avaliação com leitor de tela seguem pendentes.
- O deploy de referência é local e usa HTTP no loopback. CI hospedada,
  proteção dos dados em repouso, recuperação operacional e requisitos de LGPD
  dependem de validação adicional. A aprovação do professor não foi registrada.
- O MVP está pronto para demonstração local com dados fictícios nas condições
  testadas. O [roteiro](../ROTEIRO_DEMONSTRACAO.md) inclui o fluxo convencional
  para indisponibilidade do Ollama. Não houve ensaio humano cronometrado.

[Relatório geral](../RELATORIO_FINAL_LINGUAHUB.md) ·
[Matriz de segurança](../security/20-questoes.md)
