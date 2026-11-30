# Regras do MVP — Etapa 03

O recorte acadêmico continua sendo o App do aluno voltado ao acompanhamento de estudos. A confirmação desse contexto e do Checkpoint 3 permanece pendente. [Requisitos e critérios acadêmicos](etapa-02.md)

| Módulo | Regras do back-end |
| --- | --- |
| Conta e perfil | Cadastro único, login, logout e perfil resolvido pela sessão. Login emite uma sessão nova e continua sujeito ao limite de tentativas. |
| Idiomas e currículo | Uma inscrição por estudante e idioma. O estudante pode alterar objetivo e nível autodeclarado mantendo a data e o histórico da inscrição. O catálogo compartilhado é somente leitura. Os tópicos piloto conservam pré-requisitos e os níveis de referência nulos. As competências são cinco dimensões gerais da Memória Mestra, sem atribuição automática a tópico ou aluno. |
| Caderno | Notas pertencem à inscrição. Consulta por idioma e busca literal em título ou corpo, sem distinguir maiúsculas, com paginação por data e identificador. Edição substitui título e corpo. Nota vinculada a cartão exige preservar a origem e retorna 409 na exclusão. |
| Histórico de erros | Autoria, idioma e respostas originais permanecem no histórico. Classificação manual pode ser corrigida. Vínculos com tópicos do mesmo idioma podem ser adicionados ou retirados sem duplicação. O histórico aceita filtros de classificação, origem, tópico e período. |
| Baralhos e cartões | Nome do baralho é único por estudante e idioma. Um baralho só é excluído quando vazio. Cartões podem ser editados e movidos entre baralhos do mesmo dono e idioma. Origem, revisão e agenda são preservadas na edição. Exclusão só é permitida quando o cartão não tem revisão registrada. |
| Revisão | Mantém a agenda determinística da Etapa 02. Evento e vencimento são gravados juntos, com trava do cartão e deduplicação por `event_id` dentro do estudante. |
| Sessões manuais | O estudante declara a atividade, duração, origem e, quando conhecida, a modalidade `internal` ou `external`. `unspecified` conserva registros existentes e continua aceito. A API lista por tipo, origem e período. |
| Progresso | Agregados por dono e idioma, com intervalo inicial inclusivo e final exclusivo. Tópicos e recorrências usam os registros efetivos. Todas as seções da resposta usam a mesma visão do banco em um comando SQL. As contagens descrevem atividade registrada e não atribuem nível CEFR. |

## Reenvio e exclusão

As criações de inscrição, nota, erro, baralho, cartão e sessão aceitam
`Idempotency-Key` com UUID. Uma chave representa uma intenção por estudante e
operação. O banco reserva a chave e registra a referência do recurso dentro da
mesma transação que grava o recurso. Se duas requisições chegarem juntas, a
restrição única protege a criação. Se a operação falhar, o rollback libera a
chave. O registro guarda o hash do corpo validado e a referência, com RLS.

Repetir a mesma chave com a mesma entrada retorna 201 e o recurso em seu estado
atual. A mesma chave com entrada diferente retorna 409. Se o recurso já foi
apagado, o reenvio devolve 404 e preserva a exclusão. Para uma nova intenção, gere
outra chave. Clientes antigos podem omitir o cabeçalho. Nesse caso, cada POST
constitui um novo pedido e continua sujeito às restrições do recurso. Erros e
notas legitimamente repetidos podem ser registrados com chaves diferentes.

A revisão continua usando o `event_id` no corpo. Associação e remoção de tópico
repetidas mantêm, respectivamente, o vínculo presente ou ausente. As chaves
registradas permanecem vinculadas à conta. Uma política de retenção para uso
real deve considerar reenvios antigos. [Contrato HTTP](../architecture/api.md)
