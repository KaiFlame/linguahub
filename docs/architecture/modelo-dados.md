# Modelo relacional da Etapa 02

## Modelo conceitual

O estudante tem uma identidade e registra atividades nos idiomas em que está inscrito. O catálogo compartilhado fornece idiomas e tópicos estáveis. Uma dificuldade registrada pode receber tópicos do mesmo idioma. Cartões vivem em baralhos do estudante e podem registrar uma nota ou erro de origem. Cada revisão acrescenta um evento ao histórico e altera a agenda do cartão. Sessões registram atividade e origem autodeclaradas.

Os módulos lógicos são **core** (identidade e idiomas do estudante), **curriculum** (tópicos e pré-requisitos) e **learning** (registros e agenda). O schema físico `app` reutiliza os privilégios do migrador. **knowledge** poderá catalogar obras, licenças e trechos. **integrations** poderá registrar conectores e importações. **ai** poderá consultar fontes e dados autorizados. As três últimas áreas permanecem planejadas.

PostgreSQL oferece transações para revisão e agenda, integridade referencial para idioma e proprietário, joins e agregações para análise e uma implantação local portável. pgvector 0.8.7 está instalado no schema `extensions`. A busca vetorial, seus índices, embeddings e o armazenamento de arquivos ou mídia pertencem a etapas posteriores. [RLS no PostgreSQL](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

## Modelo lógico e cardinalidades

```mermaid
erDiagram
    USERS ||--o{ AUTH_SESSIONS : autentica
    USERS ||--o{ USER_LANGUAGES : escolhe
    LANGUAGES ||--o{ USER_LANGUAGES : identifica
    LANGUAGES ||--o{ TOPICS : organiza
    TOPICS ||--o{ TOPIC_PREREQUISITES : requer
    TOPICS ||--o{ TOPIC_PREREQUISITES : precede
    USER_LANGUAGES ||--o{ NOTES : contém
    USER_LANGUAGES ||--o{ ERRORS : contém
    USER_LANGUAGES ||--o{ DECKS : contém
    USER_LANGUAGES ||--o{ STUDY_SESSIONS : contém
    ERRORS ||--o{ ERROR_TOPICS : classifica
    TOPICS ||--o{ ERROR_TOPICS : explica
    DECKS ||--o{ FLASHCARDS : agrupa
    ERRORS o|--o{ FLASHCARDS : origina
    NOTES o|--o{ FLASHCARDS : origina
    FLASHCARDS ||--o{ REVIEWS : registra
    AUTH_ATTEMPTS {
        text bucket PK
        integer attempts
        timestamptz resets_at
    }
```

As duas associações de origem do flashcard são mutuamente exclusivas. `auth_attempts` tem chave de limitação derivada e independe de conta existente. A inscrição é a relação N:N estudante–idioma. `error_topics` materializa a associação N:N erro–tópico. `topic_prerequisites` materializa uma relação N:N dirigida entre tópicos.

## Modelo físico e dicionário

As revisões [0002](../../backend/migrations/versions/0002_core_curriculum.py) e [0003](../../backend/migrations/versions/0003_learning.py) definem tipos, defaults e grants completos. Os horários usam `timestamptz`. O cliente informa fuso nos horários opcionais de eventos. As chaves UUID são estáveis e não são credenciais.

| Objeto em `app` | Campos e chaves | Classe e invariantes |
| --- | --- | --- |
| `users` | `id uuid PK`, `email text UNIQUE`, `password_hash text`, `created_at` | Mestre restrito. E-mail canônico no cadastro, comprimento limitado, hash Argon2id |
| `auth_sessions` | `digest text PK`, `owner_id uuid FK`, `created_at`, `expires_at`, `revoked_at?` | Transacional restrito. Digest em hexadecimal de 64 posições, expiração posterior à criação, revogação opcional |
| `auth_attempts` | `bucket text PK`, `attempts int`, `resets_at` | Operacional restrito. Chave derivada, contador de 1 a 30 |
| `languages` | `code text PK`, `name text` | Mestre compartilhado. Código minúsculo de duas ou três letras |
| `user_languages` | `(owner_id, language_code) PK`, `initial_level text`, `goal text`, `enrolled_at` | Mestre privado do estudante. Nível autodeclarado A1–C2. Uma inscrição por idioma |
| `topics` | `id uuid PK`, `language_code FK`, `slug`, `title`, `illustrative bool`, `reference_level?` | Mestre curricular. Slug único no idioma. Tópico ilustrativo exige nível curricular nulo |
| `topic_prerequisites` | `(language_code, topic_id, prerequisite_id) PK`, FKs compostas para tópicos | Mestre curricular. Idioma consistente e proibição de autorreferência direta. Ciclos mais longos ficam para validação na futura curadoria |
| `notes` | `id uuid PK`, `owner_id`, `language_code`, `title`, `body`, `created_at` | Registro privado. Owner e idioma referenciam a inscrição. Título e corpo obrigatórios |
| `errors` | `id uuid PK`, `owner_id`, `language_code`, `context`, `incorrect_answer`, `correction`, `source`, `classification`, `occurred_at` | Transacional privado. Contexto, origem e classificação obrigatórios. Resposta e correção distintas |
| `error_topics` | `(owner_id, language_code, error_id, topic_id) PK` | Transacional privado. FKs compostas preservam proprietário no erro e idioma no tópico |
| `decks` | `id uuid PK`, `owner_id`, `language_code`, `name`, `created_at` | Mestre privado. Nome único por estudante e idioma |
| `flashcards` | `id uuid PK`, `owner_id`, `language_code`, `deck_id`, `error_id?`, `note_id?`, `front`, `back`, `context?`, `card_type`, `origin`, `created_at`, `next_review_at`, `interval_days` | Registro privado. Tipo textual, origem derivada, FKs compostas para baralho e origem, intervalo 0–90 |
| `reviews` | `(owner_id, event_id) PK`, `flashcard_id`, `language_code`, `rating`, `reviewed_at`, `interval_days`, `next_review_at` | Evento privado somente de acréscimo para runtime. Revisão pertence ao mesmo dono/idioma do cartão, intervalo de 1–90 e vencimento posterior |
| `study_sessions` | `id uuid PK`, `owner_id`, `language_code`, `source`, `activity`, `duration_minutes int`, `studied_at` | Evento privado. Inscrição obrigatória e duração de 1–720 min |

O símbolo `?` indica atributo anulável. Os principais indicadores analíticos são consultas calculadas sobre eventos. Os níveis autodeclarados pertencem à inscrição. Os níveis de referência pertencem aos tópicos que vierem a ser curados. Competências e fontes de conhecimento serão relações próprias quando houver curadoria e conteúdo autorizado. O progresso continua derivável do histórico.

## Normalização, índices e exclusão

Idiomas e títulos de tópicos são mestres compartilhados. A inscrição separa a preferência de cada estudante. As associações explícitas evitam listas serializadas. Duplicar proprietário e idioma nas chaves filhas possibilita vincular a integridade referencial ao mesmo escopo e aplicar RLS sem reconstruir cadeias de joins. A agenda atual do cartão é um estado operacional derivado, mantido na mesma transação que o evento auditável de revisão.

O único cascade remove sessões de autenticação se uma conta sem inscrições for excluída administrativamente. FKs do domínio usam `RESTRICT` para preservar origem, currículo e histórico. A API permite excluir nota sem vínculos. Nota já usada em flashcard retorna conflito. Contas, idiomas, erros, baralhos, cartões e revisões não têm exclusão exposta nesta etapa. A futura exclusão de conta precisa de fluxo explícito e política de retenção.

Índices compostos apoiam fila por vencimento e consultas por dono, idioma e data. As PK/UNIQUE compostas servem aos vínculos. A consulta de notas usa dono e data, e a FK da nota no cartão tem índice parcial para a verificação de exclusão. Veja as [consultas e seus planos](consultas.md).

## Ajustes da Etapa 03

A revisão [0004](../../backend/migrations/versions/0004_complete_mvp.py) adiciona
`competencies` e `idempotent_requests` e complementa a tabela de sessões.

| Objeto | Mudança |
| --- | --- |
| `competencies` | Mestre compartilhado. `code text PK` e `name text`, leitura pelo runtime. Dimensões gerais sem associação pedagógica presumida |
| `idempotent_requests` | Privado com RLS, cardinalidade 1:N com estudante. PK `(owner_id, operation, request_key)`, fingerprint SHA-256 e referência do recurso. Remoção de conta limpa seus registros de reenvio |
| `study_sessions` | Coluna `kind` com `CHECK` para `internal`, `external`, `unspecified`. O valor padrão preserva registros antigos sem inferir a modalidade |
| `decks` e `flashcards` | Baralho vazio e cartão sem revisões podem ser excluídos. FKs com `RESTRICT` preservam histórico. A edição de cartão deixa a origem intacta |

[Regras de edição e reenvio](../requirements/regras-mvp.md).

## Currículo e corpus na Etapa 05

| Objeto | Vínculo e controle |
| --- | --- |
| `linguistic_sources` | Metadados de fonte por código. Uma fonte referencia vários tópicos. |
| `topic_details` | FK composta por idioma e tópico. Objetivo, competência, seção, exemplos, faixa pedagógica provisória e estado editorial. |
| `knowledge_documents` | Uma síntese por tópico e versão. Guarda atribuição, seção, URL, SHA-256 e data de ingestão. |
| `knowledge_chunks` | Trechos por documento e posição. Um trecho por regra no piloto. Unicidade de hash por documento. |
| `knowledge_embeddings` | Vetor pgvector e dimensão associados ao trecho. A chave inclui identidade e digest do modelo. |

As revisões `0005` e `0006` preservam os tópicos referenciados pelo histórico.
O corpus tem leitura pelo runtime e a gravação é administrativa. O tutor
consulta o histórico pelas tabelas privadas protegidas por RLS. O piloto usa
ordenação exata por distância cosseno após os filtros relacionais.
[Evidências da Etapa 05](../evidence/etapa-05.md).

## Aprendizagem adaptativa

A revisão `0007` acrescenta quatro tabelas privadas, com políticas RLS e
chaves compostas de proprietário, idioma e tópico conforme a relação.

| Entidade | Cardinalidade e dados |
| --- | --- |
| `learning_preferences` | Zero ou uma por inscrição. Guarda ativação, prioridade, interesses declarados e data. Meta e nível continuam na inscrição. |
| `topic_memory` | Zero ou uma por inscrição e tópico. Guarda origem, estado, resumo de evidência e atualização. Correção elimina o resumo automático. Exclusão conserva somente a marca que impede regeneração. |
| `recommendations` | Muitas por inscrição e tópico, com assinatura de deduplicação, tipo, estado, justificativa e evidências usadas. |
| `exercise_attempts` | Muitos eventos por estudante. Guarda identificador da questão autoral, opção, correção e data. A chave inclui o proprietário e o evento. |

Notas, erros, revisões e sessões permanecem nas tabelas originais. A memória
usa contagens resumidas e referências curriculares. O auditor registra nomes
de eventos, estado e identificador da requisição no fluxo existente.
[Regras e evidências da Etapa 06](../evidence/etapa-06.md).
