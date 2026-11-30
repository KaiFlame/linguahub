# Segurança — 20 questões da FACAMP

A matriz segue os slides 80–81 do material do Prof. Me. Nivaldo T. Marcusso.
Os slides 76–79 orientam checklist e evidências. Os resultados datados constam nos
relatórios da [Etapa 01](../evidence/etapa-01.md) e [Etapa 02](../evidence/etapa-02.md) e [Etapa 03](../evidence/etapa-03.md).

| Nº | Tópico | Controle desta etapa | Pendência, proposta ou aplicação futura |
| --- | --- | --- | --- |
| 01 | Security-by-Design | Rede privada, papéis separados, autenticação revogável, escopo por sessão e integridade relacional implementados. | Revisão de ameaça a cada módulo e antes de disponibilizar acesso remoto. |
| 02 | Classificação dos dados | Catálogo compartilhado, configuração interna, registros pessoais confidenciais e credenciais/digests restritos no [dicionário](../architecture/modelo-dados.md). | Definir retenção, matriz operacional de acesso e classificação de mídias. |
| 03 | Threat Modeling | Acesso entre contas, abuso de login e perda de dados tratados pela matriz abaixo. | Ameaças de ingestão, arquivos, extensão e RAG serão analisadas quando esses fluxos existirem. |
| 04 | App e DBA | Administração, migração, autenticação e runtime segregadas. Runtime sem SUPERUSER, BYPASSRLS, propriedade e emissão de sessão. | Revisar grants a cada migration. |
| 05 | SQL Injection | Valores de requisição vinculados por SQLAlchemy, comandos estáticos e identificadores de DDL definidos no código. Limites e schemas Pydantic. | Revisar filtros e ordenação adicionados futuramente. |
| 06 | NoSQL Injection | Fora do escopo. pgvector é extensão de PostgreSQL. | Validar campos e operadores se forem introduzidos filtros semiestruturados. |
| 07 | Segredos | Senhas de infraestrutura aleatórias, `.env` ignorado, hash Argon2id, tokens armazenados como digest e scan Gitleaks. | Rotação operacional, acesso local e cofre no ambiente definitivo. |
| 08 | TLS | HTTP restrito ao loopback e SCRAM para o PostgreSQL na rede interna. | TLS não está provisionado. Antes de acesso remoto, validar certificados e hostname na API e avaliar `verify-full` no banco. |
| 09 | Autorização | Token resolve proprietário server-side. Filtro na API, RLS com USING/WITH CHECK, contexto por transação e FKs compostas. Os registros de idempotência também têm RLS. | Reaplicar isolamento em integrações, arquivos e futura recuperação de conteúdo. |
| 10 | Validação | PK, FK, UNIQUE, NOT NULL, CHECK e schemas Pydantic. Agenda e revisão são atômicas. Criações com chave são deduplicadas e downgrade com dados novos é bloqueado. | Curadoria de ciclos curriculares e regras adicionais de futuros módulos. |
| 11 | Rede | Banco interno sem porta no host. Frontend e API usam o loopback. Smoke exercita conexão permitida e bloqueio TCP. | Segmentar ingressos se houver hospedagem remota. |
| 12 | On-premises | Mínimo privilégio de serviços, isolamento Docker e persistência em volume no desenvolvimento. | Definir firewall, patches, contingência e acesso administrativo na instalação definitiva. |
| 13 | Cloud | Fora do escopo desta etapa. | Se adotada, o grupo responde por IAM, configuração, dados, aplicação e monitoramento. |
| 14 | Criptografia em repouso | Pendente. Volumes e dumps seguem o armazenamento local. | Definir criptografia, custódia e recuperação de chaves antes de dados reais. |
| 15 | Logging | Eventos JSON de identidade, negação, revisão, exclusão e conflitos relacionais têm request-id. Erros HTTP usam códigos estáveis e omitem valores de entrada. A suíte procura valores sensíveis nos logs. | Retenção, encaminhamento, alertas e auditoria administrativa. |
| 16 | DevSecOps | Ruff, tipos, Bandit, Gitleaks, auditorias de dependências, testes e workflow com integração real preparados. | Workflow ativo e YAML validado localmente. Evidência de runner hospedado e revisão de branch continuam pendentes. |
| 17 | Backup e restore | Dump lógico e restauração em projeto isolado. Roles recriadas no bootstrap, histórico, vínculos, RLS, chaves de criação e API conferidos. | Cópia externa protegida e exercício periódico. Invalidar sessões antigas antes de liberar recuperação com dados reais. |
| 18 | RTO e RPO | A recuperação da fixture foi cronometrada. | RTO/RPO de 24 h são propostas acadêmicas, dependentes de backups diários e ensaio representativo. |
| 19 | LGPD | Desenvolvimento e testes usam contas fictícias. Logs minimizam dados. | Formalizar finalidade, base legal, retenção e direitos. Exclusão de conta e exportação de dados ainda precisam de fluxo apropriado. |
| 20 | Risco residual | Comprometimento da aplicação/host, vazamento de token ou dump e indisponibilidade de backup seguem possíveis. | Proteger segredos e chaves, monitorar, revisar reativação de sessões após recuperação e validar operação antes de dados reais. |

## Ameaças prioritárias

| Ameaça | Controle e evidência | Risco residual |
| --- | --- | --- |
| Acesso indevido a outra conta | API devolve 404 para objeto inacessível, RLS filtra o runtime, FKs compostas vedam vínculos cruzados. Dois estudantes e o mesmo backend PID exercitados. | Comprometimento do processo FastAPI ou da role de autenticação, que faz parte da fronteira de confiança. |
| Abuso de login ou credencial exposta | Argon2id, digest aleatório de sessão, revogação, erro genérico e limite transacional por conta e origem. | Cadastro 409 permite inferir duplicidade. Ataques distribuídos, comprometimento do host e retenção de contadores exigem controles operacionais. |
| Perda de dados ou restore incompleto | Volume persistente, backup lógico, teste isolado de restauração com usuário real de runtime e confirmação via API. | Quebra no host, falta de cópia externa ou back-up antigo. O teste de fixture não mede a recuperação em produção. |

[Autorização e transações](autorizacao-rls.md) · [ADR de autenticação](../decisions/0003-autenticacao-local.md).
