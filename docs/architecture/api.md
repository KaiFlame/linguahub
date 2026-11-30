# API da primeira jornada

A especificação está em `GET /api/openapi.json`. O host padrão da API é
`http://127.0.0.1:8000`. Para as rotas privadas, mande
`Authorization: Bearer <token>` e use `Content-Type: application/json` quando houver corpo.
A API desaconselha cache dessas respostas por `Cache-Control: no-store`.

| Caminho abaixo de `/api` | Método | Entrada ou finalidade |
| --- | --- | --- |
| `/health` · `/openapi.json` | GET | Saúde e contrato público do ambiente local |
| `/auth/register` | POST | `email`, `password` (12–128 caracteres), retorna identificador |
| `/auth/login` | POST | E-mail e senha, retorna `access_token` e `expires_at` |
| `/auth/logout` | POST | Revoga a sessão enviada |
| `/me` | GET | Perfil da sessão corrente |
| `/languages` · `/topics` | GET | Catálogo compartilhado. Tópicos usam `language_code` |
| `/study-languages` | POST, GET | Cria ou lista inscrições. Para criar, `language_code`, `initial_level`, `goal` |
| `/notes` | POST, GET | Cria ou lista notas. Campos `language_code`, `title`, `body` |
| `/notes/{note_id}` | GET, PUT, DELETE | Consulta, substitui título e corpo ou exclui nota própria desvinculada |
| `/errors` | POST, GET | Cria ou lista erros. Campos `language_code`, `context`, `incorrect_answer`, `correction`, `source`, `classification` e `occurred_at` opcional |
| `/errors/{error_id}/topics/{topic_id}` | PUT | Associa um tópico do mesmo idioma, com repetição idempotente |
| `/decks` | POST, GET | Cria ou lista baralhos. Para criar, `language_code` e `name` |
| `/flashcards` | POST | `deck_id`, `front`, `back`; `context`, `error_id` ou `note_id` opcionais. Com `error_id`, frente e verso podem vir do erro |
| `/flashcards/{flashcard_id}` | GET | Conteúdo, origem e vencimento atuais do cartão próprio |
| `/flashcards/{flashcard_id}/reviews` | POST | `event_id` UUID gerado pelo cliente e `rating` (`again`, `hard`, `good`, `easy`) |
| `/review-queue` · `/reviews` | GET | Cartões vencidos ou eventos de revisão por idioma |
| `/study-sessions` | POST, GET | Registro manual. Na criação, idioma, `source`, `activity`, `duration_minutes` e `studied_at` opcional |
| `/progress` | GET | Cabeçalho temporal, dificuldades, recorrências, sessões e contagens por idioma |

Listagens sem idioma padrão usam `?language_code=de` quando o contrato o exigir.
Filtros temporais usam `start_at` e `end_at` ISO-8601 com fuso. O horário inicial
é inclusivo e o final exclusivo. Para consultar uma janela futura ou histórica,
informe ambos quando necessário. Criação retorna em geral 201 e exclusão/logout
retornam 204; sessão inválida, expirada ou revogada retorna 401. Acesso a objeto
de outra conta e objeto ausente retornam o mesmo 404. Duplicatas e referências que
impedem exclusão retornam 409. O limite de autenticação retorna 429.

## Demonstração por HTTP e PostgreSQL

```bash
python scripts/verify_learning.py
```

O comando percorre a API com contas independentes geradas em memória, exercita
a jornada e comprova invariantes no PostgreSQL real. Em uma stack de demonstração
já executando, `python scripts/demo_data.py` prepara duas contas fictícias com
inscrição em alemão. Repetir com o mesmo arquivo local reutiliza as identidades e
inscrições. As senhas ficam no arquivo ignorado `.secrets/etapa-02-demo.json`.
Use esse arquivo somente em ambiente descartável de demonstração.

O domínio usa dados persistidos. A etapa preserva a página de saúde do frontend.
[Regra de revisão](../decisions/0004-integridade-aprendizagem.md) ·
[Autorização e RLS](../security/autorizacao-rls.md).
