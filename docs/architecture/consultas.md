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

A verificação cria dois estudantes e dados de cenário, acrescenta 800 erros fictícios por estudante fora da janela corrente, atualiza estatísticas com `ANALYZE` e usa `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` para as oito consultas executadas pela role runtime. O script lista as linhas retornadas e os nós observados. A fixture exercita seletividade de período e proprietário. O plano depende da distribuição, volume e estatísticas. [Uso de EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html), [evidência medida](../evidence/etapa-02.md).
