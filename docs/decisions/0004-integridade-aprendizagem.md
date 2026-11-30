# ADR 0004 — Chaves de escopo e histórico de revisão

**Status** Adotado na Etapa 02, em 30/11/2026.

A API vincula a identidade à sessão e usa filtros explícitos de proprietário. O PostgreSQL completa o isolamento com RLS e FKs que incluem proprietário e idioma em relações privadas. A área curricular é compartilhada para leitura. O catálogo piloto usa exemplos autorais identificados como ilustrativos, com níveis de referência vazios.

Uma revisão trava o cartão com `FOR UPDATE`, acrescenta um evento com identificador único por estudante e atualiza o vencimento na mesma transação. Uma repetição com mesmo identificador, cartão e avaliação devolve o evento existente. Divergência gera conflito. O estado atual não sobrescreve o histórico.

| Avaliação | Intervalo em dias |
| --- | --- |
| `again` | 1 |
| `hard` | O intervalo anterior, com mínimo 1 |
| `good` | 3 na primeira revisão ou dobro do anterior, limitado a 90 |
| `easy` | 5 na primeira revisão ou triplo do anterior, limitado a 90 |

Cartão recém-criado entra na fila no horário da criação. O modelo permite registrar uma revisão voluntária antes do vencimento. A regra é determinística e não é uma implementação de SM-2 ou FSRS. A janela de relatórios e a agenda servem à demonstração funcional. Elas não medem domínio linguístico.

O downgrade 0003 interrompe a operação se houver registros de aprendizagem. O downgrade 0002 interrompe se houver contas. Em bancos com dados, a estratégia padrão é corrigir adiante ou restaurar uma cópia verificada. O downgrade de banco de fixture vazio foi testado.
