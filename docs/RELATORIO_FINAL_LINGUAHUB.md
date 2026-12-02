# LinguaHub — Relatório técnico final

## 1. Identificação

| Campo | Informação |
| --- | --- |
| Projeto | LinguaHub |
| Curso e instituição | Engenharia da Computação, FACAMP |
| Disciplina | Tratamento e Armazenamento da Informação |
| Professor | Prof. Me. Nivaldo T. Marcusso |
| Data da auditoria | 02/12/2026 |

O material local de segurança do projeto final orientou a matriz de controles.
O template oficial e o guia separado de segmentos e contextos não foram
localizados nas referências disponíveis. A estrutura segue o roteiro de entrega
da Etapa 09. Autoria acadêmica e RAs devem ser completados pelo grupo conforme
o cadastro da disciplina.

## 2. Resumo executivo

O LinguaHub reúne dificuldades, anotações, cartões e atividades de estudo em
um histórico privado. O PostgreSQL garante os vínculos e o isolamento entre
estudantes. Na mesma base, pgvector recupera trechos gramaticais que fundamentam
o tutor local. O piloto oferece 25 tópicos de alemão A1–A2 e 17 exercícios em
11 tópicos. O MVP inclui revisão espaçada, recomendações justificadas, consulta
rápida no Companion e revisão assistida de escrita. Os ensaios confirmaram
persistência, reenvio idempotente, isolamento e recuperação em banco descartável.
A validação pedagógica do modelo segue parcial.

## 3. Contextualização e proposta de valor

O recorte é um aplicativo do estudante no segmento EdTech. Baixa frequência e
pouco feedback são a dor acadêmica de referência. A dificuldade específica
observada no processo é a dispersão de textos, dúvidas e revisões entre materiais
e plataformas. O projeto liga um erro ao idioma, a um tópico do currículo, a uma
fonte consultável e à próxima ação de estudo. O histórico registra a origem
de atividades externas informadas manualmente, como estudo em outro aplicativo.
Esse encadeamento permite explicar por que determinada revisão ou prática foi
recomendada. [Base de requisitos](requirements/etapa-02.md).

## 4. Objetivos, requisitos e escopo

**Objetivo geral.** Demonstrar tratamento, armazenamento e recuperação de
informações linguísticas em uma jornada privada e reproduzível.

| Eixo | Requisito e regra |
| --- | --- |
| Identidade | O estudante cria conta, entra, encerra a sessão e mantém uma inscrição por idioma com objetivo e nível autodeclarado. O operador aplica migrations e importa fontes. O professor avalia o modelo e as evidências. |
| Registros | O estudante grava e consulta seus próprios dados. Dificuldade, tópico, cartão e baralho devem pertencer aos escopos compatíveis. |
| Revisão | Um evento atualiza histórico e agenda na mesma transação. O mesmo identificador representa a mesma tentativa ou revisão. |
| Assistência | A consulta recupera fontes do currículo piloto. A escrita sugerida e as classificações geradas precisam de conferência. Gravações de conteúdo exigem confirmação. |
| Operação | Stack local isolada, credenciais separadas, versões fixadas, migrações auditáveis, backup lógico e operação convencional com inferência desligada. |
| Indicadores | Contagens de erro e recorrência, cartões vencidos, revisões, sessões e minutos por origem, tentativas e estados por tópico. Recall@4, MRR@4, latência e tempo de restore caracterizam os ensaios técnicos. |

O escopo entregue inclui os fluxos acima, Companion interno e laboratório de
escrita. Extensão Chrome, sincronização automática com Duolingo, OCR,
reconhecimento de fala, pronúncia e avaliação automática CEFR ficam no backlog.
Recorrência e contagens descrevem eventos registrados. O trabalho não estimou
ganho causal de aprendizagem.

## 5. Processo de negócio

```mermaid
flowchart LR
  subgraph AS_IS["AS IS"]
    A[Material ou aplicativo] --> B[Erro anotado em local disperso]
    B --> C[Revisão avulsa e histórico fragmentado]
  end
  subgraph TO_BE["TO BE"]
    D[Conta e idioma ativo] --> E[Registrar erro com origem]
    E --> F[Confirmar vínculo curricular]
    F --> G[Consultar regra e fonte]
    G --> H[Confirmar cartão]
    H --> I[Revisar e registrar evento]
    I --> J[Consultar progresso e recomendação]
  end
```

Casos sem fonte ou sem runtime mantêm o estudo convencional. A associação ao
tópico permite que o erro e o resultado de revisões futuras contribuam para a
estimativa do domínio daquele tópico.

## 6. Arquitetura do sistema

```mermaid
flowchart LR
  U[Navegador em loopback] --> V[React e proxy Vite]
  V -->|rede web e API HTTP| F[FastAPI modular]
  F -->|rede storage interna| P[(PostgreSQL e pgvector)]
  M[Alembic e importadores] -->|role migradora| P
  F --> R[Tutor, escrita e diagnóstico]
  R -->|overlay inference interno| O[Ollama com Qwen3]
  P --- S[Volume PostgreSQL]
  O --- W[Volume local de modelos]
```

O Compose padrão mantém frontend, API e banco. O overlay acrescenta inferência
opcional, com Ollama sem porta publicada e modo de nuvem desativado. PostgreSQL
também fica sem porta publicada. A arquitetura modular evita um serviço ou banco
adicional para cada tipo de aprendizagem e mantém transações, permissões e
proveniência dentro da mesma base. O bootstrap separa as roles administrativa,
migradora, de autenticação e de aplicação.

| Camada | Versão fixada ou identificada |
| --- | --- |
| Backend | Python 3.11.18 e FastAPI 0.165.0, com dependências Python fixadas no `uv.lock` |
| Frontend | Node 22.23.5, React 19.3.1, TypeScript 6.0.3 e Vite 8.4.0 |
| Armazenamento | PostgreSQL 17, pgvector 0.8.7 e Alembic até `0007` |
| Runtime | Ollama 0.40.19, Qwen3 4B Q4_K_M e Qwen3 Embedding 0,6B Q8_0 |

[Ambiente](architecture/ambiente.md) · [API](architecture/api.md) ·
[Versões dos modelos e respectivos digests](evidence/etapa-05.md).

## 7. Tratamento e armazenamento da informação

**Modelo conceitual.** O estudante tem inscrições em idiomas. Cada idioma oferece
um catálogo com tópicos e pré-requisitos. O estudante produz registros privados,
revisa cartões e recebe recomendações fundamentadas em evidências do seu recorte.
Fontes gramaticais compartilhadas dão origem a documentos, trechos e vetores.

```mermaid
erDiagram
  USERS ||--o{ AUTH_SESSIONS : abre
  USERS ||--o{ USER_LANGUAGES : escolhe
  USERS ||--o{ IDEMPOTENT_REQUESTS : identifica
  LANGUAGES ||--o{ USER_LANGUAGES : recebe
  LANGUAGES ||--o{ TOPICS : organiza
  TOPICS ||--o{ TOPIC_PREREQUISITES : origina
  TOPICS ||--o{ TOPIC_PREREQUISITES : exige
  TOPICS ||--o| TOPIC_DETAILS : detalha
  COMPETENCIES ||--o{ TOPIC_DETAILS : classifica
  LINGUISTIC_SOURCES ||--o{ TOPIC_DETAILS : fundamenta
  LINGUISTIC_SOURCES ||--o{ KNOWLEDGE_DOCUMENTS : referencia
  TOPICS ||--o{ KNOWLEDGE_DOCUMENTS : agrupa
  KNOWLEDGE_DOCUMENTS ||--o{ KNOWLEDGE_CHUNKS : segmenta
  KNOWLEDGE_CHUNKS ||--o{ KNOWLEDGE_EMBEDDINGS : representa
  USER_LANGUAGES ||--o{ NOTES : mantém
  USER_LANGUAGES ||--o{ ERRORS : registra
  ERRORS ||--o{ ERROR_TOPICS : vincula
  TOPICS ||--o{ ERROR_TOPICS : categoriza
  USER_LANGUAGES ||--o{ DECKS : organiza
  DECKS ||--o{ FLASHCARDS : contém
  NOTES o|--o{ FLASHCARDS : origina
  ERRORS o|--o{ FLASHCARDS : origina
  FLASHCARDS ||--o{ REVIEWS : recebe
  USER_LANGUAGES ||--o{ STUDY_SESSIONS : acompanha
  USER_LANGUAGES ||--o| LEARNING_PREFERENCES : configura
  USER_LANGUAGES ||--o{ TOPIC_MEMORY : reúne
  TOPICS ||--o{ TOPIC_MEMORY : delimita
  USER_LANGUAGES ||--o{ RECOMMENDATIONS : recebe
  TOPICS ||--o{ RECOMMENDATIONS : orienta
  USER_LANGUAGES ||--o{ EXERCISE_ATTEMPTS : pratica
  TOPICS ||--o{ EXERCISE_ATTEMPTS : mede
```

**Modelo lógico e classificação.** Catálogo, idiomas, competências, relações de
pré-requisito e corpus são compartilhados. Notas, dificuldades, eventos,
preferências e recomendações são dados pessoais confidenciais. Digests de
sessão, credenciais e metadados de autenticação têm acesso restrito.
`auth_attempts` guarda contadores técnicos por chave de limitação e fica fora
do diagrama de relações de aprendizagem. As 25 tabelas de aplicação criadas pelas
migrations incluem 13 sob RLS. O inventário exclui a versão interna do Alembic.

**Modelo físico.** Chaves únicas preservam inscrição por idioma, vínculo
erro–tópico, eventos de revisão e tentativa e identificadores de criação.
Chaves estrangeiras compostas aplicam proprietário e idioma nos vínculos
privados. PK, FK, UNIQUE, CHECK e NOT NULL cobrem presença, valores permitidos
e referências. Associações N:N são tabelas próprias. Preferências e memória
guardam resumos delimitados. Os fatos seguem nos registros de origem. Metadados
JSONB de proveniência e evidência representam snapshots, sem copiar o histórico
integral do estudante. Índices compostos atendem às janelas por proprietário
e idioma, ao vencimento da fila e às chaves das associações.

| Revisão | Responsabilidade |
| --- | --- |
| `0001`–`0002` | Permissões de funções, identidade, autenticação, catálogo e inscrições |
| `0003`–`0004` | Registros de estudo, idempotência, competências e contratos do MVP |
| `0005`–`0006` | Detalhes curriculares, fontes, documentos, trechos e embeddings |
| `0007` | Preferências, memória, recomendações e tentativas |

**Transações e consultas.** A chave HTTP de criação é vinculada à operação,
ao proprietário e ao hash da intenção. Repetição do payload devolve o
recurso original. Um payload divergente recebe conflito. A revisão bloqueia
o cartão durante a atualização, e reaproveita o evento em caso de reenvio.
O exemplo é um recorte da consulta real de dificuldades por tópico.

```sql
SELECT t.id AS topic_id, t.title, e.classification, count(*) AS occurrences
FROM app.errors e
JOIN app.error_topics et
  ON (et.owner_id, et.language_code, et.error_id)
   = (e.owner_id, e.language_code, e.id)
JOIN app.topics t ON (t.language_code, t.id) = (et.language_code, et.topic_id)
WHERE e.owner_id = :owner_id AND e.language_code = :language_code
  AND e.occurred_at >= :start_at AND e.occurred_at < :end_at
GROUP BY t.id, t.title, e.classification
ORDER BY occurrences DESC, t.id, e.classification LIMIT :limit;
```

`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` foi executado no PostgreSQL como
role de aplicação em fixture sintética. Na Etapa 09, as consultas de erro por
tópico e recorrência usaram `Bitmap Index Scan` em
`errors_owner_language_date_idx`. Consultas pequenas de caderno, cartões e
sessões observaram varredura sequencial. Esses planos descrevem a fixture.
Os indicadores totalizam eventos na janela, agrupam erros por tema e classificam
sessões pela origem informada. [Consultas no código](../backend/app/progress.py) ·
[Planos iniciais](evidence/etapa-03.md) · [Teste final](evidence/etapa-09.md).

**Persistência semântica e recuperação.** `knowledge_documents` preserva
versão, seção, fonte, idioma e integridade. Os vetores vinculam-se ao trecho e
à identidade do modelo. A recuperação aplica filtros relacionais antes de
ordenar trechos por distância cosseno, com limite 0,62 no piloto. A amostra
pequena usa comparação exata. Um volume local mantém o banco. `pg_dump` e
`pg_restore` permitem restaurar schema e dados autorizados em projeto separado
e verificar a API do destino. [Dicionário e modelo](architecture/modelo-dados.md) ·
[Backup e restore](../README.md#backup-e-restauração).

## 8. Inteligência artificial e aprendizagem adaptativa

O currículo piloto contém 25 tópicos, com faixas provisórias A1–A2. O
importador valida referências, pré-requisitos, ciclos e duplicatas, preserva
identificadores históricos e prepara 25 documentos e vetores para a versão
testada. O corpus usa sínteses redigidas para o projeto e mantém atribuição à
Grimm Grammar de Zsuzsanna Abrams, no COERLL. A ficha da instituição indica
CC BY, sem informar versão. O modelo de embeddings usa 1.024 dimensões nos
ensaios. Busca textual nativa serviu à comparação e complementa marcadores
curados no laboratório de escrita.

A API autentica o estudante, delimita o idioma e resolve o contexto permitido.
O tutor envia pergunta e trechos ao Ollama, que gera a explicação com Qwen3 4B.
O servidor valida os números de referência e anexa a proveniência persistida.
Citação válida comprova a origem do trecho. A correção linguística requer
conferência. O laboratório segmenta a entrada de até 480 caracteres, recupera
em lote e oferece até cinco sugestões ancoradas no texto. O original fica
preservado. A prévia aplica somente mudanças localizáveis e fundamentadas.

- **Revisão espaçada.** Se `d` é o intervalo anterior em dias, `again` agenda 1,
  `hard` agenda `max(1,d)`, `good` começa em 3 ou usa `min(90,2d)`, e `easy`
  começa em 5 ou usa `min(90,3d)`.
- **Domínio.** Na janela de 30 dias, contam-se erros, a última tentativa por
  questão e a última revisão por cartão com tópico. Dois erros ou duas evidências
  desfavoráveis sinalizam dificuldade. Quatro acertos, em pelo menos dois dias,
  sem contraprovas na janela, sinalizam evidência consistente. Dois acertos
  acima da soma de erros e contraprovas sinalizam consolidação. Demais eventos
  indicam aprendizagem e a ausência de eventos deixa o estado em aberto.
- **Memória e planejamento.** Preferências declaradas e estados inferidos têm
  origem distinta. Correção e exclusão da inferência ficam disponíveis. A
  seleção considera formato preferido, recorrência, termos do objetivo e
  interesses, faixa provisória, fila e pré-requisitos.
- **Diagnóstico e prática.** Regras locais cobrem padrões iniciais com `mit`
  e `weil`. O LLM pode sugerir classificação e tópico, sujeitos a validação
  e confirmação. As 17 questões autorais têm correção determinística.

RAG condiciona a resposta a trechos recuperados. A memória individual guarda
resumos e preferências no PostgreSQL. Os pesos do modelo permanecem fixos.
Esses mecanismos não realizam fine-tuning ou estimativa CEFR. [Curadoria e
avaliação](evidence/etapa-05.md) · [Heurísticas adaptativas](evidence/etapa-06.md) ·
[Revisão de escrita](evidence/etapa-08.md).

## 9. Implementação e interface

`backend/app` separa identidade, currículo, registros, cartões, progresso,
conhecimento e serviços adaptativos. Alembic define o schema em
`backend/migrations`. O React em `frontend/src` organiza navegação, componentes,
fluxos de estudo e contratos. As rotas autenticadas incluem
`/api/study-languages`, `/api/errors`, `/api/flashcards`, `/api/progress`,
`/api/tutor`, `/api/adaptive/actions` e `/api/writing/review`. O Companion usa
essas operações existentes. A paleta Rose Quartz Evening usa creme e branco
como base e bordô nas ações e navegação. [Contratos HTTP](architecture/api.md) ·
[Identidade visual](architecture/identidade-visual.md).

![Visão geral executada no Chromium, Etapa 04.1](evidence/screenshots/etapa-04-1-paleta/dashboard-1440.png)

*Figura 1. Visão geral em desktop com dados fictícios da Etapa 04.1.*

![Tutor local na Etapa 05](evidence/screenshots/etapa-05/tutor-1440.png)

*Figura 2. Tutor local com dificuldade e explicação, capturado na Etapa 05.*

![Perfil de aprendizagem em tela estreita, Etapa 06](evidence/screenshots/etapa-06/perfil-390.png)

*Figura 3. Perfil e controle de memória a 390 px, Etapa 06.*

O Companion e o laboratório têm registros textuais de teste integrado nas
[evidências 07](evidence/etapa-07.md) e [08](evidence/etapa-08.md).

## 10. Segurança, privacidade e recuperação

Senha de estudante usa Argon2id. O navegador mantém o Bearer em memória, e o
banco armazena o digest da sessão revogável. O proprietário é derivado da
sessão. RLS aplica `USING` e `WITH CHECK` sobre o contexto transacional,
complementada por consultas parametrizadas e chaves compostas. A API usa 404
para objetos fora do escopo. O cliente aborta pedidos e descarta dados privados
ao encerrar a sessão. Logs estruturados usam identificador de pedido e tipo
de evento. As rotas de IA recebem dados delimitados, filtram padrões explícitos
e restringem o tamanho e a concorrência. O laboratório valida âncoras e citações,
e o Companion abre o Google Tradutor sem colocar conteúdo ou token no link.

O ambiente demonstrado usa HTTP em loopback e SCRAM no PostgreSQL. TLS,
criptografia em repouso, gestão operacional de backups e conformidade integral
com a LGPD permanecem pendentes. Backups podem restaurar sessões anteriormente
válidas. A operação com dados reais exige revogação pós-restauração e regras de
retenção. RTO e RPO de 24 h são metas acadêmicas propostas. Os ensaios locais
medem recuperação de fixtures e não estabelecem essas metas em produção.
[Matriz das 20 questões](security/20-questoes.md) ·
[Políticas de autorização](security/autorizacao-rls.md).

## 11. Metodologia de validação e resultados

Os ensaios usam contas fictícias, PostgreSQL real, projetos Compose
descartáveis e Chromium quando há interface. As etapas anteriores têm
fixtures e tempos próprios.

| Origem | Ambiente e resultado registrado | Limite |
| --- | --- | --- |
| 01–03 | Compose no Windows. Na 01, restore mínimo em 6,57 s. Na 02, RLS entre contas, constraints e SQL. Na 03, restore com API e RLS em 14,06 s. | Fixtures distintas. |
| 04 e 04.1 | Jornada do MVP. Na 04.1, 13 grupos passaram em Chromium e WebKit no Windows, com layout de 320 a 1440 px. | WebKit no Windows não é execução nativa de Safari. |
| 05 | Busca vetorial com Recall@4 de 10/10 e MRR@4 de 1,00. Tutor citou a seção esperada em 9/10 e se absteve em 2/2 fora do escopo. Restore do corpus e vetores em 6,28 s. | Amostra exploratória. Houve erros gramaticais mesmo com referência válida. |
| 06 | Duas contas receberam planos diferentes para dativo e ordem verbal. Restore adaptativo em 13,45 s. Um diagnóstico do modelo foi descartado, com retorno à regra existente. | Evidência de personalização técnica. |
| 07 | Colagem, referência real e cartão com reenvio idempotente, além de nota e dificuldade no fluxo sem Ollama. | Entrada manual em popup interno. |
| 08 | Redação obteve sugestões para `mit dem Zug` e posição final de `möchte`. Recuperação de 154,3 ms e geração de 27,25 s naquele ensaio. | Um texto fictício e inferência em CPU. |
| 09 | 27 testes unitários e 13 grupos da suíte Chromium aprovados. Busca textual e vetorial com Recall@4 de 1,00 na fixture de dez casos relevantes. Geração real de 19,10 s no tutor e 27,99 s na escrita. Restore de 15,21 s até verificação de API e RLS, 16,64 s para a fixture adaptativa e 6,58 s para o acervo vetorial. | Windows e containers Linux. Cada duração corresponde à sua fixture. A jornada automatizada de 5,223 s não estima a apresentação. [Evidências](evidence/etapa-09.md). |

[Resultados e comandos da auditoria final](evidence/etapa-09.md).

## 12. Histórico de desenvolvimento

| Etapa | Entrega e decisão | Evidência |
| --- | --- | --- |
| 01 | Compose, rede privada, bootstrap, pgvector e backup | [01](evidence/etapa-01.md) |
| 02 | Jornada de dados, chaves compostas e RLS | [02](evidence/etapa-02.md) |
| 03 | Contratos do backend, idempotência e evolução do MVP | [03](evidence/etapa-03.md) |
| 04 | Frontend de estudo ligado à API | [04](evidence/etapa-04.md) |
| 04.1 | Refinamento visual, responsividade e teclado | [04.1](evidence/etapa-04-1.md) |
| 05 | Currículo, corpus vetorial e tutor local | [05](evidence/etapa-05.md) |
| 06 | Memória individual, diagnóstico, prática e plano | [06](evidence/etapa-06.md) |
| 07 | Companion interno no lugar da extensão nesta entrega | [07](evidence/etapa-07.md) |
| 08 | Laboratório textual com fontes e confirmação | [08](evidence/etapa-08.md) |
| 09 | Auditoria dirigida, evidências consolidadas e demonstração | [09](evidence/etapa-09.md) |

## 13. Instalação, reprodução e repositório

Repositório privado `KaiFlame/linguahub`. A entrega está na branch local
`codex/etapa-09-final`. O código auditado parte do commit `53ff3cc`.
O commit de entrega, que contém este relatório, é identificado com
`git rev-parse --short codex/etapa-09-final`.

```bash
git switch codex/etapa-09-final
python scripts/setup_env.py
docker compose config --quiet
docker compose up -d --wait database
python scripts/provision_auth.py
docker compose run --rm --build migrate
python -c "from pathlib import Path; import subprocess; subprocess.run(['docker','compose','run','--rm','-T','migrate','python','-m','app.curriculum_import'], input=Path('data/curriculum/de-a1-a2.json').read_bytes(), check=True)"
docker compose up -d --build --wait
```

Para ativar a IA, prepare o volume externo `linguahub-rag-models` com os pesos
fixados conforme a Etapa 05 quando ainda estiver vazio. Reutilize o volume
existente nas demais execuções.

```bash
docker compose -f compose.yaml -f compose.rag.yaml up -d --wait ollama backend frontend
docker compose -f compose.yaml -f compose.rag.yaml run --rm migrate python -m app.knowledge_import --embeddings
python scripts/demo_data.py
```

Acesse `http://127.0.0.1:5173/?demonstracao=1`. Use contas fictícias em uma
stack separada. Para testes, consulte a seleção de comandos da
[Etapa 09](evidence/etapa-09.md). Ao encerrar, use `docker compose down` ou
`docker compose -f compose.yaml -f compose.rag.yaml down`, conforme o perfil
iniciado. Esses comandos podem ser executados sem remover os volumes.
[Pré-requisitos](../README.md#pré-requisitos) ·
[Preparação dos pesos](evidence/etapa-05.md#execução) ·
[Roteiro](ROTEIRO_DEMONSTRACAO.md).

## 14. Limitações e trabalhos futuros

O piloto contempla alemão com faixas provisórias e avaliação pedagógica
parcial. Respostas do LLM podem errar e a latência varia em CPU. O tutor e
a revisão gerada dependem do runtime local. A implantação de referência usa
loopback e carece de TLS e proteção de dados em repouso comprovados. CI
hospedada, testes de macOS reais, leitores de tela e auditoria completa de
acessibilidade seguem pendentes. Próximas investigações incluem curadoria
linguística, validação com estudantes, expansão curricular, extensão Chrome,
integrações automáticas, OCR e pronúncia.

## 15. Conclusão

O MVP é demonstrável localmente como trabalho de Tratamento e Armazenamento da
Informação. As trilhas permitem explicar o percurso do dado desde sua captura,
passando por validação, armazenamento relacional, indexação semântica e uso em
revisão. A personalização se apoia em registros verificáveis. A governança
técnica da demonstração está registrada e a aprovação acadêmica depende da
avaliação do professor.

## 16. Referências bibliográficas

- MARCUSSO, Nivaldo T. *Segurança da Informação e Cibersegurança em Bancos de Dados*. FACAMP, v1, slides 76–81. Cópia acadêmica local, consultada em 02/12/2026.
- ABRAMS, Zsuzsanna. *Grimm Grammar*. COERLL, The University of Texas at Austin, edição web, CC BY conforme a ficha institucional. Consulta em 02/12/2026. [Ficha da obra](https://coerll.utexas.edu/coerll/oer/grimm-grammar/).
- COERLL; Department of Germanic Studies. *Deutsch im Blick*. 2ª ed., 2017, CC BY 4.0 na edição consultada. Consulta em 02/12/2026. [Edição](https://coerll.utexas.edu/dib/pdfs/DeutschImBlick-textbook.pdf).
- CONSELHO DA EUROPA. *CEFR Companion Volume* e descritores. 2020, consulta bibliográfica em 02/12/2026. [Descritores](https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors).
- POSTGRESQL GLOBAL DEVELOPMENT GROUP. *PostgreSQL 17 Documentation*. Políticas por linha e backup lógico, documentação utilizada no projeto. [Políticas RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) · [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html).
- PGVECTOR. *pgvector* v0.8.7, extensão PostgreSQL utilizada pelo projeto. [Repositório oficial](https://github.com/pgvector/pgvector/tree/v0.8.7).
- QWEN TEAM. *Qwen3-4B* e *Qwen3-Embedding-0.6B*. Apache License 2.0, modelos utilizados, consulta em 02/12/2026. [Geração](https://huggingface.co/Qwen/Qwen3-4B) · [Embeddings](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B).
- OLLAMA. *Structured Outputs*. Documentação do esquema de geração local utilizado, consulta em 02/12/2026. [Documentação](https://docs.ollama.com/capabilities/structured-outputs).
