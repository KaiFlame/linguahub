# ADR 0002 — Identidades separadas no PostgreSQL

**Status:** adotado para desenvolvimento em 30/11/2026.

O bootstrap do volume vazio instala pgvector em `extensions` sob a conta
administrativa e restringe o acesso padrão do banco. O migrador é proprietário
do schema `app` e aplica Alembic sob demanda. A aplicação recebe CONNECT e
USAGE nos schemas necessários. As migrations futuras deverão conceder
os privilégios de dados por objeto. A primeira revisão retira o EXECUTE de
PUBLIC por padrão para funções futuras criadas pelo migrador.

O PostgreSQL permanece na rede interna do Compose, com senhas distintas
e autenticação SCRAM. O backup lógico preserva os objetos e privilégios
do banco, e a restauração usa um projeto Compose isolado com as roles
provisionadas primeiro. Antes de introduzir dados de estudantes, a API e o
banco precisam de testes de autorização e políticas RLS por tabela aplicável,
incluindo contexto do usuário limitado à transação quando houver pool.
