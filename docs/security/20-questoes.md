# Segurança inicial — 20 questões da FACAMP

A matriz segue o material do Prof. Me. Nivaldo T. Marcusso, slides 80–81.
Os slides 76–79 detalham o checklist e as evidências do projeto final.
**Implementado** indica configuração ou código presente. Consulte o
[registro da Etapa 01](../evidence/etapa-01.md) para os resultados observados.

| Nº | Tópico | Etapa 01 | Evidência ou etapa seguinte |
| --- | --- | --- | --- |
| 01 | Security-by-Design | Implementado no desenho de rede, nas identidades e na configuração inicial. | [Arquitetura](../architecture/ambiente.md), ADRs e smoke. Reavaliar a cada módulo de dados. |
| 02 | Classificação | Proposta. Público: material licenciado para divulgação. Interno: configuração não sensível. Confidencial: notas, erros e progresso. Restrito: segredos e gravações que demandem proteção reforçada. | Criar inventário com owners, permissões, finalidade e retenção antes de coletar dados. |
| 03 | Threat modeling | Modelagem inicial das três ameaças descritas abaixo. | Reavaliar após introduzir identidade, importação e RAG. |
| 04 | App e DBA | Implementado. Administração, migrador e runtime distintos. Runtime sem SUPERUSER, BYPASSRLS, DDL no schema de aplicação e acesso ao histórico do Alembic. | Bootstrap SQL, Alembic e testes de sessão, atributos e bloqueio no smoke. |
| 05 | SQL injection | O endpoint usa SQL estático e a role de privilégio mínimo. | Para valores dinâmicos, use parâmetros do driver e allow-list para identificadores. Testar consultas reais quando existirem. |
| 06 | NoSQL injection | Fora do escopo. O pgvector é uma extensão PostgreSQL. | Filtros semiestruturados futuros devem validar tipos, campos e operadores. |
| 07 | Segredos | `.env` fora do Git e dos builds. Senhas aleatórias distintas. Gitleaks configurado na CI. | Controle de ACL local, rotação operacional e integração com cofre conforme o ambiente. |
| 08 | TLS | Pendente para conexões de aplicação. Desenvolvimento usa HTTP de loopback e autenticação SCRAM no banco privado. | Adotar HTTPS e validar cadeia e hostname. Para conexões remotas ao PostgreSQL, exigir TLS e avaliar `verify-full`. |
| 09 | Autorização | Roles do banco disponíveis. Autorização por estudante e RLS pendentes. | Derivar a identidade da sessão, autorizar por objeto e cobrir leitura, alteração e exclusão entre dois alunos. Usar contexto transacional com pool. |
| 10 | Validação | Configuração tipada via Pydantic. Alembic operacional como mecanismo de evolução. | Adicionar constraints, relações e invariantes de domínio na primeira fatia funcional. |
| 11 | Rede | Banco em rede interna sem porta host. Web e API publicados no loopback. | Smoke confere configuração, resolução no frontend e acesso autorizado pelo backend. |
| 12 | On-premises | Segmentação e usuários restritos no desenvolvimento local. | Se o deploy for local, validar firewall, SO suportado, atualização, acesso administrativo e backup fora do host. |
| 13 | Cloud | Fora do escopo desta etapa. Hospedagem definitiva pendente. | Se adotada, o grupo responde por IAM, dados, aplicação, configuração, rede, monitoramento e testes de backup. |
| 14 | Criptografia em repouso | Pendente. Volumes e dumps não têm criptografia configurada pelo projeto. | Selecionar criptografia, custódia e procedimento de recuperação de chaves antes dos dados reais. |
| 15 | Logging | Logs operacionais da API e do banco ficam disponíveis via Compose. Erros HTTP de saúde não devolvem segredos. | Definir eventos de auditoria, identificadores de requisição, retenção, acesso e alertas. |
| 16 | DevSecOps | Procedimentos e workflow preparados com lint, tipos, testes, Bandit, Gitleaks e auditorias npm/Python. | Registrar execução da pipeline, tratar avisos e revisar grants/migrations por pull request. |
| 17 | Backup e restore | Operações lógicas com `pg_dump` e `pg_restore`. O smoke restaura fixture e compara resultado em outro projeto. | Medir recuperação com volumes representativos, proteger a cópia e incluir arquivos externos e chaves quando aplicável. |
| 18 | RTO e RPO | Proposta acadêmica de RTO 24 h e RPO 24 h. | Definir frequência e cópia separada, medir recuperação completa e ajustar as metas. A duração do smoke não mede RTO/RPO. |
| 19 | LGPD | Etapa só com fixtures fictícias. | Antes de coletar dados, revisar finalidade, base legal, minimização, retenção, controle do titular e tratamento de voz e IA. |
| 20 | Risco residual | Credenciais do host, falha de autorização e recuperação indisponível permanecem riscos. | Evoluir para proteção do host e credenciais, verificação entre contas e backups protegidos com restauração recorrente. |

## Ameaças iniciais

| Ameaça | Controle desta etapa | Risco e evidência seguinte |
| --- | --- | --- |
| Acesso entre contas | Privilégio mínimo e fronteira entre runtime e migrador. | Sem dados pessoais para testar RLS. Demonstrar testes cruzados de API, SQL e futura recuperação. |
| Entradas maliciosas na API ou banco | Rota de saúde sem entrada de negócio, SQL estático e DDL limitado. | Validar e parametrizar filtros, uploads e consultas à medida que os contratos surgirem. A configuração inicial não comprova a segurança de endpoints futuros. |
| Conteúdo malicioso no futuro RAG | Inferência e ingestão ausentes na Etapa 01. | Tratar documentos como dados, validar permissão antes da recuperação e limitar as ferramentas executáveis por agentes. |
