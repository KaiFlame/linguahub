# Segurança — 20 questões da FACAMP

A matriz segue os slides 80–81 do material do Prof. Me. Nivaldo T. Marcusso.
Os slides 76–79 orientam checklist e evidências. Os resultados datados constam nos
relatórios da [Etapa 01](../evidence/etapa-01.md), [Etapa 02](../evidence/etapa-02.md),
[Etapa 03](../evidence/etapa-03.md), [Etapa 04](../evidence/etapa-04.md) e na
[auditoria final](../evidence/etapa-09.md). A
[Etapa 09.1](../evidence/etapa-09-1.md) registra a conferência da
instalação, do provisionamento e dos arquivos da entrega.

| Nº | Tópico | Controle na entrega final | Pendência, proposta ou aplicação futura |
| --- | --- | --- | --- |
| 01 | Security-by-Design | Rede privada, papéis separados, autenticação revogável, escopo por sessão e integridade relacional implementados. | Revisão de ameaça a cada módulo e antes de disponibilizar acesso remoto. |
| 02 | Classificação dos dados | Catálogo compartilhado, configuração interna, registros pessoais confidenciais e credenciais/digests restritos no [dicionário](../architecture/modelo-dados.md). | Definir retenção, matriz operacional de acesso e classificação de mídias. |
| 03 | Threat Modeling | A matriz abaixo cobre acesso entre contas, abuso de login, perda de dados e instruções inseridas no RAG. | Ampliar os casos adversariais de RAG e modelar ameaças de futuros fluxos de arquivos e extensão. |
| 04 | App e DBA | Administração, migração, autenticação e runtime segregadas. Runtime sem SUPERUSER, BYPASSRLS, propriedade e emissão de sessão. | Revisar grants a cada migration. |
| 05 | SQL Injection | Valores de requisição vinculados por SQLAlchemy, comandos estáticos e identificadores de DDL definidos no código. Limites e schemas Pydantic. | Revisar filtros e ordenação adicionados futuramente. |
| 06 | NoSQL Injection | Fora do escopo. pgvector é extensão de PostgreSQL. | Validar campos e operadores se forem introduzidos filtros semiestruturados. |
| 07 | Segredos | Senhas de infraestrutura aleatórias, `.env` ignorado, hash Argon2id, tokens armazenados como digest e scan Gitleaks. A interface guarda o Bearer em memória e o envia no cabeçalho de autorização. | Rotação operacional, acesso local e cofre no ambiente definitivo. |
| 08 | TLS | HTTP restrito ao loopback e SCRAM para o PostgreSQL na rede interna. | TLS não está provisionado. Antes de acesso remoto, validar certificados e hostname na API e avaliar `verify-full` no banco. |
| 09 | Autorização | O servidor resolve o proprietário pelo token. Filtro na API, RLS com USING/WITH CHECK, contexto por transação e FKs compostas. Os registros de idempotência também têm RLS. A interface desmonta o estado privado no logout e na expiração. O tutor valida registros pessoais antes da recuperação. | Reaplicar isolamento em integrações, arquivos e eventual indexação pessoal. |
| 10 | Validação | PK, FK, UNIQUE, NOT NULL, CHECK e schemas Pydantic. Formulários confirmam exclusões. Agenda e revisão são atômicas. Criações com chave são deduplicadas. O importador rejeita referências curriculares inválidas e ciclos. | Revisar novas fontes e ampliar a avaliação defensiva de entradas e documentos. |
| 11 | Rede | Banco interno sem porta no host. Frontend e API usam o loopback. Smoke exercita conexão permitida e bloqueio TCP. | Segmentar ingressos se houver hospedagem remota. |
| 12 | On-premises | Mínimo privilégio de serviços, isolamento Docker e persistência em volume no desenvolvimento. | Definir firewall, patches, contingência e acesso administrativo na instalação definitiva. |
| 13 | Cloud | Fora do escopo desta etapa. | Se adotada, o grupo responde por IAM, configuração, dados, aplicação e monitoramento. |
| 14 | Criptografia em repouso | Pendente. Volumes e dumps seguem o armazenamento local. | Definir criptografia, custódia e recuperação de chaves antes de dados reais. |
| 15 | Logging | Eventos JSON de identidade, negação, revisão, exclusão e conflitos relacionais têm request-id. Erros HTTP usam códigos estáveis e omitem valores de entrada. A interface exibe o identificador da requisição recebido em erros para diagnóstico. | Retenção, encaminhamento, alertas e auditoria administrativa. |
| 16 | DevSecOps | Ruff, mypy, pytest, Bandit, ESLint, Prettier, build, Gitleaks e auditorias Python/npm passaram localmente na Etapa 09. Há workflow versionado. | Execução em runner hospedado e revisão da branch ainda sem evidência. |
| 17 | Backup e restore | Dump lógico em ambiente fictício. Roles recriadas no bootstrap. API, integridade e RLS verificadas no destino. Ensaios adicionais conferiram memória, tentativas e igualdade do snapshot de corpus e vetores. | Cópia externa protegida e exercício periódico. Invalidar sessões antigas antes de liberar recuperação com dados reais. |
| 18 | RTO e RPO | Na Etapa 09 foram medidos 15,21 s até API e RLS, 16,64 s até conferência da fixture adaptativa e 6,58 s até comparação do acervo semântico. | RTO e RPO de 24 h são propostas acadêmicas, dependentes de backups diários e ensaio representativo. |
| 19 | LGPD | Desenvolvimento e testes usam contas fictícias. Logs minimizam dados. | Formalizar finalidade, base legal, retenção e direitos. Exclusão de conta e exportação de dados ainda precisam de fluxo apropriado. |
| 20 | Risco residual | Comprometimento da aplicação/host, vazamento de token ou dump e indisponibilidade de backup seguem possíveis. | Proteger segredos e chaves, monitorar, revisar reativação de sessões após recuperação e validar operação antes de dados reais. |

## Ameaças prioritárias

| Ameaça | Controle e evidência | Risco residual |
| --- | --- | --- |
| Acesso indevido a outra conta | API devolve 404 para objeto inacessível, RLS filtra o runtime, FKs compostas vedam vínculos cruzados. Dois estudantes e o mesmo backend PID exercitados. | Comprometimento do processo FastAPI ou da role de autenticação, que faz parte da fronteira de confiança. |
| Abuso de login ou credencial exposta | Argon2id, digest aleatório de sessão, revogação, erro genérico e limite transacional por conta e origem. | Cadastro 409 permite inferir duplicidade. Ataques distribuídos, comprometimento do host e retenção de contadores exigem controles operacionais. |
| Perda de dados ou restore incompleto | Volume persistente, backup lógico, teste isolado de restauração com usuário real de runtime e confirmação via API. | Quebra no host, falta de cópia externa ou back-up antigo. O teste de fixture não mede a recuperação em produção. |
| Instruções inseridas no corpus ou em registros pessoais | O tutor recebe dados delimitados, descarta padrões explícitos de comando no corpus, não tem ferramentas e passa referências por validação no servidor. Material curricular somente leitura pelo runtime. A API verifica a propriedade do registro e o idioma antes de consultar o modelo. | Instruções indiretas podem escapar do filtro. Citação válida comprova procedência do trecho, enquanto a fidelidade da interpretação requer revisão. |

## Controles do navegador na Etapa 04

- O cliente envia Bearer apenas em requisições relativas pelo proxy local.
  O token fica em memória e as requisições omitem credenciais de cookie. A
  sessão atual depende do cabeçalho explícito de autorização. Uma eventual
  adoção de cookie exige reavaliar CSRF.
- O fechamento da sessão descarta dados privados, estado de formulários e
  requisições pendentes do cliente. A interface diferencia a saída local da
  revogação remota quando o servidor não responde.
- Notas, dificuldades, cartões e registros digitados são renderizados como
  texto pelo React. Um script executado no mesmo contexto do navegador ainda
  poderia interferir na sessão. Antes de exposição remota, revisar CSP, TLS e
  a política de origens.
- A confirmação visual de exclusão e o bloqueio de cliques repetidos ajudam na
  interação. A API continua responsável por proprietário, vínculos, deduplicação
  e histórico.

[Autorização e transações](autorizacao-rls.md) · [ADR de autenticação](../decisions/0003-autenticacao-local.md).

## Tutor contextual na Etapa 05

- **Questões 04, 05 e 09.** Corpus e histórico pessoal têm permissões distintas. As consultas privadas usam o contexto transacional da sessão e RLS. Notas e erros de outra conta retornam 404 antes da recuperação. Os filtros da busca são parametrizados.
- **Questões 10 e 11.** Pergunta, carga HTTP, quantidade de trechos, concorrência e tempo de inferência têm limites. O Ollama do overlay executa em rede interna, sem porta publicada e com modo de nuvem desativado.
- **Questões 15, 19 e 20.** O fluxo não guarda o texto da pergunta nem embeddings pessoais. O estudante escolhe incluir o objetivo e histórico recente, e confirma a gravação de notas e cartões. O processamento local ainda depende da confiança no operador e no runtime autorizado. A avaliação de respostas e ataques variados requer revisão adicional.

[Evidências da Etapa 05](../evidence/etapa-05.md).

## Aprendizagem adaptativa na Etapa 06

- **Questões 04, 05 e 09.** Quatro tabelas privadas adicionais usam RLS e
  vínculos compostos. O proprietário vem da sessão. A API valida o idioma e
  o objeto antes de encaminhar diagnóstico, planejamento ou prática.
- **Questões 10, 15 e 19.** Tentativas deduplicadas por evento registram a
  alternativa e o resultado. Preferências podem suspender recomendações e o
  estudante pode corrigir ou excluir uma inferência. Os logs registram o
  resultado da operação e o identificador da requisição.
- **Questões 08, 11 e 20.** A IA continua opcional na rede interna do
  overlay. O diagnóstico filtra comandos explícitos e valida a saída
  estruturada. Uma sugestão semanticamente errada ainda pode passar na
  validação estrutural. A revisão humana continua necessária.

[Evidências da Etapa 06](../evidence/etapa-06.md).

## Companion, escrita e auditoria final

- **Questões 07, 09, 10 e 19.** A colagem é iniciada pelo estudante.
  Explicações e revisão usam o contexto autorizado. A gravação depende de
  confirmação e reutiliza a chave em reenvios. O atalho externo do Companion
  depende de ação explícita, sem token ou histórico pessoal. A Etapa 09
  verificou negativa de acesso à segunda conta e troca de sessão no navegador.
- **Questões 03, 08, 11 e 20.** A revisão de escrita limita a entrada a 480
  caracteres. As suítes descartaram o trecho de controle inserido no corpus e
  rejeitaram a instrução de controle na escrita. Os casos não exaurem as
  variações possíveis. Em HTTP 503, operações convencionais ficaram
  disponíveis. A entrega permanece local, com HTTP no loopback.
- **Questão 19.** O tratamento de dados reais exige confirmação de finalidade,
  base legal, retenção e processos de atendimento aos titulares. O ensaio com
  contas fictícias documenta controles técnicos locais.

[Companion](../evidence/etapa-07.md) · [Escrita](../evidence/etapa-08.md) ·
[Auditoria final](../evidence/etapa-09.md).
