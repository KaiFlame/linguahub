# API do MVP

O OpenAPI versionado em execução está em `GET /api/openapi.json` e identifica a
API como 0.8.0. O endereço direto de desenvolvimento é `http://127.0.0.1:8000`.
Pela página em `http://127.0.0.1:5173`, o Vite encaminha caminhos relativos
`/api/...` ao FastAPI. Rotas privadas recebem `Authorization: Bearer <token>`.
Quando houver corpo, use JSON.

| Caminho abaixo de `/api` | Método | Finalidade |
| --- | --- | --- |
| `/curriculum?language_code=de` | GET | Tópicos curados, proposta de faixa, objetivos, competências, exemplos, pré-requisitos e referências. Aceita `topic_id` e paginação. |
| `/tutor` | POST | Explicação local com fontes conferidas. Recebe `question`, `language_code`, `answer_language` (`pt`/`de`), `topic_id`, `source`, `version`, `note_id`, `error_id` e `include_history`. Somente pergunta e idioma de estudo são obrigatórios. |
| `/writing/review` | POST | Revisão assistida de até 480 caracteres no piloto alemão. Recebe `text`, `language_code` e `include_history` opcional. Devolve original, prévia sugerida e alterações ancoradas com categoria, explicação e referências conferidas. A consulta é somente leitura. |
| `/adaptive/actions` | POST | Encaminhamento tipado. Recebe `language_code` e `intent`. Veja o contrato abaixo. |
| `/adaptive/{language_code}/profile` · `/plan` · `/difficulties` | GET | Perfil, proposta e histórico do plano, e grupos de erros. `difficulties` aceita `days` de 7 a 90, com padrão de 30. |
| `/adaptive/{language_code}/preferences` | PUT | Grava `enabled`, `focus` (`balanced`, `review`, `practice`) e `interests` até 240 caracteres. |
| `/adaptive/{language_code}/topics/{topic_id}/memory` | PUT, DELETE | PUT recebe `state` para corrigir uma estimativa. DELETE retira o tópico da personalização e elimina o estado e a evidência persistidos no item de memória. Ambos retornam 204. |
| `/adaptive/{language_code}/recommendations/{id}` | PATCH | Confirma `status` como `accepted` ou `ignored`. Reenvio do mesmo estado retorna 204. |
| `/adaptive/{language_code}/attempts` | POST | Registra `event_id`, `exercise_code` e `choice` como índice da opção a partir de zero. Reenvio idêntico devolve o evento original. ID com corpo divergente retorna 409. |
| `/health` · `/openapi.json` | GET | Saúde e contrato público do ambiente local |
| `/auth/register` | POST | `email`, `password` de 12 a 128 caracteres. Retorna o identificador de conta |
| `/auth/login` · `/auth/logout` | POST | Login retorna `access_token`, `token_type` e `expires_at`. Logout revoga a sessão enviada |
| `/me` | GET | Perfil da sessão corrente |
| `/languages` · `/competencies` · `/topics` | GET | Catálogos compartilhados. Tópicos usam `language_code` e incluem `prerequisite_ids` |
| `/study-languages` | POST, GET | Inscrição ou lista. Campos `language_code`, `initial_level` e `goal` |
| `/study-languages/{language_code}` | PUT | Substitui nível autodeclarado e objetivo, com `initial_level` e `goal` obrigatórios |
| `/notes` | POST, GET | Cria ou lista notas. Campos `language_code`, `title` e `body`. Lista com `language_code` opcional e `q` literal em título ou corpo |
| `/notes/{note_id}` | GET, PUT, DELETE | Consulta, substitui título e corpo ou exclui nota desvinculada própria |
| `/errors` | POST, GET | Campos `language_code`, `context`, `incorrect_answer`, `correction`, `source`, `classification` e `occurred_at` opcional. Lista com idioma obrigatório e filtros `classification`, `source`, `topic_id` e período |
| `/errors/{error_id}` | GET | Detalhe do erro próprio, incluindo `topic_ids` |
| `/errors/{error_id}/classification` | PATCH | Corrige `classification` |
| `/errors/{error_id}/topics/{topic_id}` | PUT, DELETE | Adiciona ou retira associação. Criação limitada ao mesmo idioma |
| `/decks` | POST, GET | Cria ou lista baralhos. Campos `language_code`, `name` |
| `/decks/{deck_id}` | PUT, DELETE | Renomeia com `name` ou exclui baralho vazio |
| `/flashcards` | POST, GET | Cria cartão ou lista com `language_code` e `deck_id` opcional. Na criação, `deck_id`, `front`, `back` e opcionais `context`, `error_id` ou `note_id`. Com erro de origem, frente e verso podem ser derivados |
| `/flashcards/{flashcard_id}` | GET, PUT, DELETE | Consulta, edita ou exclui cartão sem histórico. PUT recebe frente e verso, `context` opcional (omitido ou nulo limpa o contexto) e `deck_id` opcional para mover dentro do mesmo idioma |
| `/flashcards/{flashcard_id}/reviews` | POST | Registra `event_id` UUID e `rating` (`again`, `hard`, `good`, `easy`) |
| `/review-queue` · `/reviews` | GET | Cartões vencidos ou eventos por idioma. A fila aceita `topic_id` vinculado a erro de origem. O histórico aceita período. |
| `/study-sessions` | POST, GET | Sessões manuais com idioma, `source`, `activity`, `duration_minutes`, `studied_at` opcional e `kind` (`internal`, `external` ou `unspecified`). Lista com tipo, origem e período opcionais |
| `/progress` | GET | Dificuldades, recorrências, origens e contagens por idioma e período |

Use `limit` de 1 a 100 e `offset` de 0 a 10.000 nas listagens paginadas. O
período usa `start_at` inclusivo e `end_at` exclusivo em ISO-8601 com fuso. O
histórico de revisões e o progresso usam os últimos 30 dias por padrão. Filtros
de origem comparam o texto completo sem distinguir caixa.

## Exemplos exercitados na verificação

| `intent` | Campos adicionais | Resultado |
| --- | --- | --- |
| `explain` | Campos de `/tutor` | Resposta RAG com referências conferidas. |
| `diagnose` | `error_id`, `use_model` opcional | Proposta de tópico e classificação com origem e estado da inferência. A confirmação passa pelos controles de edição existentes. |
| `recommend` | Nenhum | Grava a proposta atual de forma idempotente, quando a personalização está ativa. |
| `prepare_review` | `topic_id` | Contagem de cartões, exercício disponível e erro próprio sugerido para preparar cartão. |
| `generate_exercise` | `topic_id` | Seleção de questão do catálogo autoral, com versão curricular e fonte, sem expor o gabarito. |
| `progress` | Nenhum | Perfil de aprendizagem, com evidências e pré-requisitos por tópico. |

O tutor exige inscrição no idioma. Referências privadas são resolvidas com a
sessão, RLS e o idioma ativo. A resposta indica `answered` ou
`insufficient_evidence`. Retorna as citações conferidas e `retrieval_ms` e
`generation_ms` em milissegundos. A API pode responder 413 para corpo acima
de 8 KiB, 422 para entrada inválida, 429 para ocupação e 503 quando o runtime
estiver indisponível. A gravação de material usa as rotas de notas e cartões.

O catálogo retorna os cinco itens inseridos pela revisão 0004 sob sessão válida.

```http
GET /api/competencies
Authorization: Bearer <token>
```

```json
[
  {"code":"interaction","name":"Interação"},
  {"code":"listening","name":"Compreensão oral"},
  {"code":"reading","name":"Leitura"},
  {"code":"speaking","name":"Produção oral"},
  {"code":"writing","name":"Escrita"}
]
```

O teste usa uma requisição de nota como a seguir e compara o corpo retornado nas
duas respostas 201. Substitua o marcador do cabeçalho por um UUID gerado no cliente. O identificador e a data do recurso são gerados pelo banco.

```http
POST /api/notes
Authorization: Bearer <token>
Content-Type: application/json
Idempotency-Key: <uuid>

{"language_code":"de","title":"Marca%_ fictícia","body":"Corpo da anotação"}
```

A consulta `GET /api/notes?language_code=de&q=marca%25_&limit=1` localiza a
nota do estudante. Com `offset=1`, a lista vazia observada foi `[]`.
O teste de concorrência confirmou o mesmo `id` nas duas criações. Se a conexão HTTP cair, refaça o POST com a mesma chave e o mesmo corpo. Na revisão, preserve o `event_id` em vez do cabeçalho.

Em recurso alheio, a resposta tem o mesmo contrato de um recurso ausente.

```json
{"code":"not_found","detail":"Recurso indisponível."}
```

Na saúde com banco indisponível, o teste verificou a resposta 503.

```json
{"code":"service_unavailable","detail":"Banco de dados indisponível."}
```

## Estados para o React

| HTTP | Tratamento |
| --- | --- |
| 200 com `[]` | Mostrar estado vazio da coleção. Progresso vazio tem arrays vazios e contagens zero |
| 201 / 204 | Usar o recurso retornado. Para 204, encerrar sem tentar decodificar JSON |
| 401 `unauthorized` | Descartar sessão inválida, expirada ou revogada e pedir login. Na rota de login, mostrar erro genérico |
| 404 `not_found` | Mostrar recurso indisponível e atualizar a coleção se necessário |
| 409 `conflict` | Mostrar o detalhe. Pode representar duplicata, chave reutilizada com outro corpo ou exclusão incompatível com histórico |
| 422 `validation_error` | Mapear itens por `detail[].loc` quando `detail` for lista. Validadores de negócio também podem trazer uma mensagem em texto |
| 429 `rate_limited` | Respeitar `Retry-After`. Evitar reenvios automáticos de login |
| 500 ou 503 | Mostrar falha e guardar `X-Request-ID` para diagnóstico. Reenvios de mutações usam a mesma chave de intenção |

O servidor aplica `Cache-Control: no-store` e fornece `X-Request-ID`. A interface
mantém o Bearer em memória, envia o cabeçalho de autorização e descarta o estado
no logout ou no 401. Uma mudança para cookies ou exposição fora do loopback
exige revisão de CSRF e TLS.

`python scripts/verify_learning.py` executa a jornada real em PostgreSQL
descartável. `python scripts/demo_data.py` prepara duas contas fictícias
em uma stack local de demonstração. A reutilização da fixture requer seu arquivo
local ignorado `.secrets/etapa-02-demo.json`. [Regras de negócio](../requirements/regras-mvp.md) ·
[Autorização e RLS](../security/autorizacao-rls.md)
