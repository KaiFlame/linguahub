# Consultas do acompanhamento de estudos

O SQL executado pela API está nos módulos indicados. Os parâmetros são vinculados via SQLAlchemy. O identificador de proprietário vem da sessão. Cada consulta privada usa esse filtro mais as políticas RLS. A janela é semiaberta `[start_at, end_at)` e tem 30 dias por padrão, com limite de 366 dias. Listagens principais aceitam `limit` e `offset`.

| Questão | SQL no código | Demonstração |
| --- | --- | --- |
| Idiomas estudados | `STUDY_LANGUAGES`, JOIN inscrição–idioma | `GET /api/study-languages` |
| Erros por idioma e tópico | `ERRORS_BY_TOPIC`, dois JOINs, agrupamento por tópico e classificação | `GET /api/progress?language_code=de` → `errors_by_topic` |
| Erros recorrentes no período | `REPEATED_ERRORS`, agregação com `HAVING count(*) >= 2` por par normalizado para caixa baixa | `recurring_errors` |
| Cartões disponíveis | `DUE_CARDS`, vencimento até o horário da instrução e ordem crescente | `GET /api/review-queue?language_code=de` |
| Histórico de revisões | `REVIEW_HISTORY`, janela filtrada e eventos ordenados | `GET /api/reviews?language_code=de` |
| Sessões por origem | `SESSIONS_BY_SOURCE`, contagem e soma de minutos | `sessions_by_source` |
| Total de atividades | `ACTIVITY_TOTALS`, cinco contagens de tipos distintos. A API soma as colunas | `activities` |
| Tópicos associados a dificuldades | `TOPIC_DIFFICULTIES`, ocorrências e última data por tópico | `topic_difficulties` |

Fontes canônicas. [Inscrições e idiomas](../../backend/app/curriculum.py), [consultas de progresso](../../backend/app/progress.py).

```bash
python scripts/verify_learning.py
```

A suíte cria dois estudantes com 800 erros fictícios históricos por estudante, roda `ANALYZE` e examina 13 planos pela role runtime. Os oito planos de referência são acompanhados pelos de progresso completo, caderno, histórico filtrado, cartões por baralho e sessões filtradas. Cada plano mostra linhas retornadas e nós observados. O plano depende da distribuição, volume e estatísticas. [Uso de EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html) · [Evidência da Etapa 03](../evidence/etapa-03.md)

## Consolidação do MVP

- O resumo de progresso monta as agregações de referência em um `SELECT` via SQLAlchemy, com uma visão consistente das contagens e grupos no PostgreSQL. Arrays sem ocorrências chegam como `[]`. As consultas não fazem uma requisição ao banco por item da lista.
- O histórico de erros usa intervalo e `EXISTS` na associação. A PK composta `error_topics_pkey` ajuda a verificar vínculos e o índice `errors_owner_language_date_idx` atende dono, idioma e período. A busca de notas usa `strpos(lower(...), lower(:search))`, preservando caracteres como `%` e `_` como texto.
- O índice `flashcards_deck_created_idx` cobre a seleção de cartões por dono, idioma e baralho e auxilia a integridade quando se exclui baralho. `reviews_flashcard_idx` cobre a FK consultada na exclusão de cartão. Na fixture pequena, o otimizador pode preferir varredura sequencial. A etapa não faz comparação de ganho antes e depois.
- O agrupamento por origem soma sessões e duração. A modalidade de sessão é filtrável na listagem. Registros anteriores recebem `unspecified`.
[SQL de caderno, erros e sessões](../../backend/app/learning.py) · [SQL de cartões](../../backend/app/flashcards.py) · [SQL de progresso](../../backend/app/progress.py)
