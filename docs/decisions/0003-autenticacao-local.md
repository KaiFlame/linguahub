# ADR 0003 — Sessões opacas e autenticação local

**Status** Adotado na Etapa 02, em 30/11/2026.

FastAPI valida e-mails e senhas, e Argon2id usa 64 MiB, três iterações e paralelismo dois. Cada login gera um segredo aleatório de 256 bits. A resposta entrega o Bearer uma vez. O banco guarda SHA-256 do token, expiração de oito horas e revogação por sessão. A revisão dos parâmetros deve acompanhar a capacidade do ambiente e a evolução da biblioteca.

A credencial de runtime `linguahub_app` não pode consultar hashes nem emitir sessões. `linguahub_auth` executa as funções específicas de identidade e limitação, sem acesso direto às tabelas pessoais. As duas ficam no processo FastAPI. Uma invasão completa desse processo compromete ambas. Funções `SECURITY DEFINER` pertencem ao migrador, usam `search_path` fixo com objetos do projeto qualificados e têm EXECUTE concedido por assinatura.

Bearer sem cookie permite uma API independente da futura estratégia do navegador, com revogação simples e sem depender de um provedor. O navegador não recebe uma implementação de armazenamento de token nesta etapa. Quando a interface definitiva for criada, decidir como manter a sessão sem expor credenciais ao JavaScript persistente e aplicar CSRF se cookies passarem a autenticar requisições. A stack atual opera em HTTP no loopback. [Argon2-cffi](https://argon2-cffi.readthedocs.io/en/stable/api.html), [funções PostgreSQL](https://www.postgresql.org/docs/17/sql-createfunction.html)

A janela fixa de cinco minutos admite cinco tentativas de login por conta normalizada e 30 por endereço observado. Cadastro admite dez por endereço. Contam tentativas aceitas pela janela, inclusive logins bem-sucedidos. Logins incorretos e contas ausentes devolvem o mesmo erro. O cadastro duplicado devolve 409 e pode indicar a presença do endereço. Antes de exposição remota, revisar enumeração, limitação na borda, identificação confiável de IP, expurgo de buckets e sessões e TLS.
