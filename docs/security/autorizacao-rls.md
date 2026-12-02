# Autorização e Row-Level Security

O corpus da Etapa 05 é somente leitura para a role do app. O tutor verifica
inscrição e propriedade antes da recuperação. O contexto privado segue por
uma conexão restrita ao runtime local, depois de RLS e filtros explícitos.
Salvar material requer confirmação e usa os fluxos existentes de notas e
cartões. [Testes e riscos residuais](../evidence/etapa-05.md).

1. O cliente envia `Authorization: Bearer ...`. A API valida formato e calcula o digest do token.
2. Uma transação da role `linguahub_app` usa `set_config('linguahub.session_digest', digest, true)`. O parâmetro `true` limita a configuração à transação aberta.
3. `app.current_student()` resolve proprietário pelo digest, verificando revogação e validade no PostgreSQL. Nenhuma rota aceita `owner_id` do cliente. A API usa o proprietário derivado como parâmetro em toda consulta privada.
4. As treze tabelas privadas do MVP, incluindo memória, preferências, recomendações, tentativas e idempotência, têm RLS. `USING` limita linhas visíveis ou elegíveis a mudança. `WITH CHECK` restringe os valores inseridos ou alterados. Sem contexto válido, a função retorna NULL e o predicado não autoriza a linha.
5. O resultado é produzido dentro da transação. Commit ou rollback encerra o contexto. A conexão pode voltar ao pool e servir outro estudante. Esse caminho foi exercitado com pool de uma conexão e o mesmo `pg_backend_pid()`.

| Identidade | Limite |
| --- | --- |
| `linguahub_admin` | Bootstrap, provisionamento, backup e restore. Credencial fica fora do serviço FastAPI |
| `linguahub_migrator` | DDL e propriedade em `app`. Proprietários podem atravessar RLS, o que preserva a capacidade de migrations controladas |
| `linguahub_auth` | Executa cadastro, lookup específico do verificador, emissão de sessão e limitação. Sem grants diretos nas tabelas e sem acesso ao domínio pessoal |
| `linguahub_app` | Sessão corrente, perfil próprio e revogação da sessão corrente. Leitura no currículo e grants seletivos no domínio privado, com RLS. Sem propriedade, SUPERUSER, BYPASSRLS, DDL ou acesso às tabelas de segredos |

As chaves estrangeiras compostas continuam protegendo a integridade porque verificações referenciais e políticas RLS têm papéis distintos. A API devolve 404 indistinguível para objeto ausente ou de outra conta. Grants de atualização são por coluna. Metas e nível autodeclarado, classificação manual, nome do baralho e conteúdo e destino do cartão são editáveis dentro do proprietário. O cálculo da agenda usa a transação de revisão. Revisões são acrescentadas ao histórico. Currículo e competências são somente leitura. O código registra eventos de autenticação, negação, revisão e exclusão com request-id e data, sem conteúdo da requisição.

A API usa duas credenciais dentro do mesmo processo. Revogação não interrompe retroativamente uma instrução SQL já iniciada. Uma restauração antiga pode recolocar uma sessão que era válida no instante do dump. Antes de disponibilizar uma recuperação a usuários reais, é necessário invalidar as sessões do backup, rever segredos e testar TLS. A proteção do host e o destino dos logs e dumps são responsabilidades operacionais. [Políticas RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [configuração transacional](https://www.postgresql.org/docs/17/functions-admin.html).

O diagnóstico opcional lê somente a dificuldade selecionada pelo estudante
na própria conta e idioma. O modelo recebe trechos limitados do registro e
uma lista curricular fechada. A API valida tópico e classificação e retorna
uma proposta. O estudante confirma as mudanças pelos controles do caderno.
Planejamento e correção de exercícios usam regras e consultas parametrizadas.
O histórico privado é descartado no navegador ao encerrar a sessão, e as
requisições de um idioma são canceladas na troca de contexto.
