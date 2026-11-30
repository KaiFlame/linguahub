# Recorte acadêmico e requisitos da Etapa 02

## Contexto

| Campo | Delimitação |
| --- | --- |
| Segmento | Educação / EdTech |
| Contexto provisório | App do aluno |
| Processo | Acompanhamento de estudos |
| Dor indicada no enunciado | Baixa frequência e pouco feedback |
| Problema específico | O estudante espalha erros, notas e revisões entre materiais e plataformas. Consegue registrar atividades, mas tem dificuldade para ligar uma dificuldade à próxima revisão e acompanhar o histórico |
| Alinhamento | Macroetapas 5 e 6, escolha/modelagem do banco e implementação de schema, índices e consultas |
| Checkpoint 3 | Banco de dados e modelagem. Apresentar a jornada, o ER, as chaves compostas, a consulta de fila, os planos e o teste entre contas. Aprovação e confirmação do contexto continuam pendentes |

Fontes de escopo consultadas incluem a Memória Mestra v1.0, o protótipo conceitual e os slides 76–81 do material de segurança do Prof. Me. Nivaldo T. Marcusso. O guia separado de segmentos e contextos não foi localizado. A dor, a numeração das macroetapas e o Checkpoint 3 seguem o enunciado da Etapa 02.

## Objetivo, atores e processo

O objetivo desta etapa é demonstrar que um estudante consegue registrar uma dificuldade, convertê-la em flashcard, revisar e recuperar seu histórico privado em um banco real. O estudante mantém os próprios registros. O responsável técnico aplica migrations e provisiona o catálogo compartilhado. O professor avalia o modelo, as consultas e as evidências no Checkpoint 3.

| Processo | Fluxo |
| --- | --- |
| AS IS | Estudo em materiais dispersos → anotações e erros em locais diferentes → revisão avulsa → histórico incompleto |
| TO BE | Conta autenticada → idioma, nível autodeclarado e objetivo → anotação ou erro manual → associação curricular → flashcard → revisão registrada e novo vencimento → histórico e contagens por período |

## Escopo funcional e regras

| ID | Requisito e regra de negócio | Aceitação |
| --- | --- | --- |
| RF-01 | Criar conta de e-mail normalizado, entrar e sair. A sessão é opaca, revogável e expira por tempo de servidor | Duplicata recusada, credencial incorreta negada, sessão revogada ou expirada rejeitada |
| RF-02 | Inscrever-se uma vez por idioma com nível autodeclarado e objetivo | O mesmo estudante recebe conflito ao repetir a inscrição. Dois estudantes podem escolher o mesmo idioma |
| RF-03 | Registrar nota e erro com contexto, classificação manual, origem e horário. Associar tópicos do idioma do erro | A associação repetida mantém uma linha. Vínculos cruzados por idioma são recusados |
| RF-04 | Manter baralho e cartão textual manual, associado a nota ou derivado de erro | O cartão pertence ao dono e ao idioma do baralho. O cartão derivado do erro pode herdar frente, verso e contexto |
| RF-05 | Registrar revisão e atualizar vencimento | Evento e vencimento são atômicos. A repetição concorrente do mesmo evento preserva um único registro |
| RF-06 | Registrar atividade externa declarada pelo estudante | Duração e origem entram no agrupamento de sessões. A origem é um texto informado pelo usuário |
| RF-07 | Consultar fila, histórico e indicadores básicos | A API recupera apenas dados da sessão e calcula contagens no período solicitado |

| ID | Requisito não funcional | Aceitação |
| --- | --- | --- |
| RNF-01 | Isolamento pela API e pelo PostgreSQL | Duas contas, testes de leitura, alteração, exclusão, inserção e reúso da mesma conexão |
| RNF-02 | Integridade relacional e evolução reproduzível | PK, FK, UNIQUE, NOT NULL e CHECK aplicadas por Alembic. Upgrade sobre revisão 0001 com fixture preservada |
| RNF-03 | Recuperação verificável | Restaurar objetos, dados, papéis e políticas em projeto isolado e reabrir a API |
| RNF-04 | Custo e portabilidade de desenvolvimento | Compose, lockfiles, caminhos relativos e imagens Linux AMD64/ARM64. Registrar as plataformas efetivamente executadas |
| RNF-05 | Rastreabilidade com minimização | Eventos críticos com identificador gerado pelo servidor e sem senha, token ou texto do estudante |

## Indicadores

| Indicador | Definição e interpretação |
| --- | --- |
| Atividades na janela | Soma de notas, erros, cartões criados, eventos de revisão e sessões, filtrados por proprietário e idioma. Um erro e a revisão decorrente são eventos distintos |
| Frequência de revisão | Número de eventos no histórico no período. A agenda usa a avaliação registrada em cada evento |
| Dificuldades recorrentes | Pares resposta incorreta/correção com pelo menos duas ocorrências, ignorando caixa. Tópicos podem aparecer em mais de um vínculo |
| Fila disponível | Cartões com vencimento menor ou igual ao relógio do PostgreSQL |
| Estudo externo | Contagem e minutos das sessões autodeclaradas agrupados por origem |
| Recuperação e isolamento | Tempo medido para restaurar a fixture e comportamento dos testes cruzados. Metas operacionais de RTO/RPO permanecem propostas |

As métricas descrevem a atividade registrada. A etapa não mede proficiência CEFR nem o efeito causal do LinguaHub sobre aprendizagem. Os resultados da fixture estão no [relatório da etapa](../evidence/etapa-02.md).

## Fora do escopo

Interface definitiva, extensão Chrome, OCR, fala, escrita automatizada, RAG, agentes, memória de LLM, corpus ou currículo completo, conectores externos, login federado, recuperação por e-mail e deploy remoto. Alemão é o piloto técnico provisório, com tópicos ilustrativos sem nível curricular atribuído.
