# LinguaHub

O LinguaHub é um projeto de Engenharia da Computação da FACAMP para a disciplina de Tratamento e Armazenamento da Informação. A proposta é reunir registros de estudo de idiomas, organizar um currículo consultável e apoiar o estudante com revisão e explicações fundamentadas.

A **Etapa 04** entrega o espaço de estudos em React. A interface conecta Visão geral, Meus idiomas, Caderno e dificuldades, Flashcards e Progresso à API FastAPI e ao PostgreSQL. O alemão é o idioma piloto, com tópicos ilustrativos e nível de referência em aberto. A paleta Rose Quartz Evening orienta a identidade desta versão. [Arquitetura e identidade](docs/architecture/ambiente.md) · [Evidências da Etapa 04](docs/evidence/etapa-04.md).

A **Etapa 04.1** coloca a fila de revisão e as ações rápidas no início da
Visão geral, distingue os recortes de atividade e refina o uso por teclado e
em telas estreitas. [Identidade visual](docs/architecture/identidade-visual.md) · [Comparação e evidências](docs/evidence/etapa-04-1.md).

A **Etapa 05** acrescenta a biblioteca gramatical piloto de alemão A1–A2 e um
tutor opcional com fontes rastreáveis. A biblioteca funciona com o currículo
importado. O tutor também precisa dos vetores e do Ollama local.
[Execução, modelos e evidências](docs/evidence/etapa-05.md).

A **Etapa 06** acrescenta perfil de aprendizagem por idioma, recomendações
explicadas, diagnóstico de dificuldades e exercícios de lacuna com correção
determinística. Abra **Visão geral → Abrir meu plano** ou **Perfil de
aprendizagem**. O currículo piloto deve estar importado. O modelo local é
opcional para explicações e sugestão de classificação.
[Algoritmos, reprodução e evidências](docs/evidence/etapa-06.md).

A **Etapa 07** oferece o **Companion** na navegação do espaço de estudos.
Cole ou digite um trecho, consulte o tutor local ou prepare uma anotação,
um cartão ou uma dificuldade para confirmar. A navegação móvel mostra o
mesmo atalho como **Consulta**. [Roteiro e evidências](docs/evidence/etapa-07.md).

A **Etapa 08** adiciona o **Laboratório de escrita** ao Companion e ao
tutor contextual. Revise trechos de até 480 caracteres em alemão, compare
o original com a versão sugerida e confira as fontes antes de confirmar
uma anotação, um cartão ou uma dificuldade.
[Uso e evidências da revisão textual](docs/evidence/etapa-08.md).

A **Etapa 09** consolida a entrega acadêmica e a auditoria integrada. O
MVP foi exercitado com PostgreSQL, duas contas fictícias e inferência
real no Ollama. A demonstração também funciona em modo convencional.
[Relatório geral](docs/RELATORIO_FINAL_LINGUAHUB.md) ·
[Roteiro de apresentação](docs/ROTEIRO_DEMONSTRACAO.md) ·
[Testes finais e limitações](docs/evidence/etapa-09.md).

## Arquitetura e ferramentas

| Serviço | Escolha | Função |
| --- | --- | --- |
| Frontend | Node.js 22, React 19, Vite 8 e TypeScript 6 | Interface de estudo, sessão em memória e proxy de desenvolvimento para a API |
| API | Python 3.11, FastAPI, Pydantic, SQLAlchemy e Psycopg 3 | Backend preparado como monólito modular, com conexão autenticada ao banco |
| Banco | PostgreSQL 17 e pgvector 0.8.7 | Persistência relacional e suporte a vetores no mesmo SGBD |
| Migrações | Alembic | Evolução versionada sob identidade própria |
| Ambiente | Docker Compose, `uv.lock` e `package-lock.json` | Imagens multiarch e instalações reproduzíveis |

O navegador acessa o Vite pelo loopback. O Vite encaminha `/api` ao backend na rede `web`. Somente o backend, o banco e o migrador participam da rede Docker interna `storage`. Consulte a [arquitetura e inferência local](docs/architecture/ambiente.md) e a [matriz de segurança](docs/security/20-questoes.md).

## Pré-requisitos

- **Windows 10/11** — use uma edição, build e versão de WSL 2 ainda aceitos pela versão do Docker Desktop instalada. Ative a virtualização e selecione containers Linux. A compatibilidade com Windows 10 depende do ciclo de suporte da Microsoft e do Docker. Consulte os [requisitos oficiais para Windows](https://docs.docker.com/desktop/setup/install/windows-install/).
- **macOS Intel ou Apple Silicon** — instale a distribuição Docker Desktop da arquitetura do Mac, em uma versão de macOS aceita pelo fornecedor. A stack usa manifestos AMD64 e ARM64 com seleção nativa. Consulte os [requisitos oficiais para macOS](https://docs.docker.com/desktop/setup/install/mac-install/).
- **Ambos** — Git, Docker Engine com Compose **2.22 ou posterior** para o fluxo com Watch (Compose v5 também funciona), Python **3.11+** para os scripts locais e acesso inicial aos registros públicos de imagens e dependências. Use `python3` onde `python` não existir. Node e uv são opcionais no host e necessários apenas para as verificações nativas da stack correspondente.

O uso educacional no Docker Desktop segue os termos de sua licença. Docker Engine e Compose podem ser usados com outro ambiente que forneça a mesma interface de containers Linux. As verificações observadas estão nos relatórios da [Etapa 01](docs/evidence/etapa-01.md), [Etapa 02](docs/evidence/etapa-02.md) e [Etapa 03](docs/evidence/etapa-03.md). [Licenciamento do Docker Desktop](https://docs.docker.com/subscription/desktop-license/), [Compose Watch](https://docs.docker.com/compose/how-tos/file-watch/).

## Primeira execução

1. Use o checkout entregue da branch local `codex/etapa-09-final`.

   ```bash
   git switch codex/etapa-09-final
   git log -1 --oneline
   ```

   A origem histórica é o [repositório privado](https://github.com/KaiFlame/linguahub).
   Para clonar em outra máquina, confirme primeiro que a branch de entrega
   está disponível no remoto para sua conta. A branch padrão pode não
   conter o MVP final.

2. Inicie o Docker e confira `docker info` e `docker compose version`. Gere o arquivo local de ambiente.

   ```bash
   python scripts/setup_env.py
   ```

   O script gera quatro senhas distintas. Ao encontrar um `.env` da Etapa 01, acrescenta a credencial de autenticação ausente e mantém as demais. Consulte `.env.example` para os nomes e portas editáveis. Mantenha o `.env` protegido e use `docker compose config --quiet` para validar sem imprimir os segredos interpolados.

3. Inicie o banco, prepare a role de autenticação, aplique o schema e inicie a stack.

   ```bash
   docker compose config --quiet
   docker compose up -d --wait database
   python scripts/provision_auth.py
   docker compose run --rm --build migrate
   docker compose up -d --build --wait
   docker compose ps
   ```

   | Endereço padrão | Serviço |
   | --- | --- |
   | `http://127.0.0.1:5173` | Aplicação LinguaHub |
   | `http://127.0.0.1:8000/api/health` | Saúde da API: HTTP 200 com banco acessível, HTTP 503 quando indisponível |
   | `http://127.0.0.1:8000/api/openapi.json` | Contrato da API e modelos de requisição |
   | `database:5432` | PostgreSQL na rede interna do Compose |

   O provisionamento é idempotente e necessário para volumes existentes da Etapa 01. Em banco com dados, faça e verifique um backup antes do upgrade.

4. Para acompanhar o ambiente, editar código e encerrar:

   ```bash
   docker compose logs --tail=100
   docker compose watch
   docker compose down
   ```

   O Watch é opcional. Execute-o em um terminal durante a edição do código. Ele sincroniza os fontes no container, e Vite e Uvicorn recarregam os serviços. Ao alterar dependências, atualize o lockfile e reconstrua a imagem. O comando `down` preserva o volume do banco.

## Demonstração local

Use um banco descartável para a apresentação. Com o ambiente em execução, rode
`python scripts/demo_data.py` para preparar duas contas fictícias com inscrição
em alemão. As credenciais ficam no arquivo local ignorado
`.secrets/etapa-02-demo.json`. Mantenha esse arquivo fora da apresentação. Para
demonstrar o primeiro acesso, cadastre uma conta fictícia nova pela interface e
conclua o onboarding com nível autodeclarado e objetivo.

1. Entre no LinguaHub e selecione **Alemão** no seletor de idioma.
2. Em **Caderno e dificuldades**, registre uma dificuldade de demonstração. Por
   exemplo, no contexto de uso de *mit*, registre `den Zug` como resposta e
   `dem Zug` como correção. Associe o tópico correspondente se ele estiver disponível.
3. Abra a dificuldade e escolha **Criar flashcard**. Se o idioma ainda estiver
   sem baralhos, crie um para guardar o cartão.
4. Em **Para revisar**, inicie a revisão, revele a resposta e registre a
   avaliação. O servidor calcula a próxima data.
5. Abra **Progresso** para conferir o registro e a avaliação nas contagens e
   no histórico. As contagens descrevem atividades registradas.

O Bearer fica somente em memória. Recarregar a página, encerrar a sessão ou
atingir sua validade volta ao login. Após entrar novamente, a aplicação consulta
os dados persistidos. [Contrato HTTP](docs/architecture/api.md).

Para preparar um volume de demonstração isolado, importar currículo e
corpus e ativar opcionalmente o Ollama, siga o
[roteiro de apresentação](docs/ROTEIRO_DEMONSTRACAO.md).

## Verificações

Execute o smoke de infraestrutura com o Docker em execução. O teste usa portas alocadas pelo Docker, senhas temporárias, projetos próprios e um único registro fictício. Ele verifica frontend e API, migrações, rede, permissões, pgvector, persistência e backup/restore. Os recursos descartáveis do teste são removidos ao final.

```bash
python scripts/smoke.py
python scripts/verify_learning.py
```

O primeiro comando testa a infraestrutura com a revisão de referência 0001. O segundo valida o MVP em projetos descartáveis, com dois estudantes, filtros, reenvios concorrentes, RLS, EXPLAIN e backup/restore. O navegador usa caminhos relativos `/api` pelo proxy Vite. Os formulários reaproveitam a chave de criação em reenvios da mesma intenção e mantêm o `event_id` ao tentar enviar novamente uma avaliação. [Endpoints](docs/architecture/api.md) · [Modelo relacional](docs/architecture/modelo-dados.md) · [Recorte acadêmico](docs/requirements/etapa-02.md).

Para validar a interface no Chromium, disponibilize o módulo `playwright` no
ambiente de teste e um navegador compatível. Use `LINGUAHUB_PLAYWRIGHT_DIR` para
indicar a pasta do módulo se ele estiver fora da resolução padrão do Node. O
script usa o Chromium instalado pelo Playwright ou o executável indicado em
`LINGUAHUB_BROWSER_PATH`, por exemplo uma instalação local do Chrome.

```bash
python scripts/verify_frontend.py
python scripts/verify_frontend.py --browser webkit
```

Para a segunda execução, instale o binário WebKit com `playwright install
webkit` pela CLI do módulo disponível. O teste sobe um projeto Compose
descartável com portas dinâmicas, aplica as migrações, cadastra contas fictícias
e grava capturas em `docs/evidence/local/etapa-04-1/<navegador>/`. Use
`--screenshots <pasta>` para trocar o destino. O volume de teste, com o idioma
extra usado para verificar a troca de contexto, é removido ao final.
[Roteiro e resultados](docs/evidence/etapa-04-1.md).

Para rodar as verificações nativas do backend, instale **uv 0.13.10** e use Python **3.11**. A partir da raiz:

```bash
uv sync --project backend --locked
uv run --project backend --locked ruff check backend scripts
uv run --project backend --locked ruff format --check backend scripts
uv run --project backend --locked mypy --config-file backend/pyproject.toml backend/app scripts
uv run --project backend --locked pytest -c backend/pyproject.toml backend/tests
uv run --project backend --locked bandit -q -r backend/app backend/migrations
uv run --project backend --locked pip-audit --strict
```

Para o frontend, use Node **22.13+** da linha 22 e npm. Execute em `frontend/`:

```bash
npm ci --no-audit --no-fund
npm run lint
npm run format:check
npm run typecheck
npm run build
npm audit --audit-level=moderate
```

O workflow Linux executa as verificações em pull requests para `main` e sob acionamento manual. As execuções manuais devem usar a cota disponível. Use commits curtos e coesos, de preferência Conventional Commits, por exemplo `chore: update development dependencies`. Revise também a lista de arquivos antes de cada envio.

## Backup e restauração

O backup lógico usa a conta administrativa no próprio container e grava o arquivo diretamente no host, de modo binário em Windows e macOS. O comando exige que o arquivo de destino ainda não exista.

```bash
python scripts/db_archive.py backup backups/local-001.dump
python scripts/db_archive.py restore backups/local-001.dump
```

O restore cria outro projeto Compose, exibe seu nome e mantém o banco restaurado para conferência. Verifique os dados com `docker compose -p <projeto-restaurado> exec database psql -U linguahub_admin -d linguahub` e a senha administrativa local. Use `docker compose -p <projeto-restaurado> down` para parar a instância de conferência. Execute somente dumps confiáveis e proteja os arquivos com as permissões e a criptografia adequadas no host. O dump cobre objetos e dados desse banco. Roles globais e senhas são provisionadas pelo bootstrap do destino, e a configuração, arquivos externos e chaves devem ter seu próprio procedimento de recuperação. [Documentação do pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [documentação do pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html).

## Problemas comuns

| Sintoma | O que conferir |
| --- | --- |
| Motor inacessível | Abra o Docker Desktop, aguarde a inicialização do motor Linux e confira `docker info` e o contexto em `docker context ls`. No Windows, verifique também o WSL 2. |
| Porta ocupada | Ajuste `FRONTEND_PORT` ou `BACKEND_PORT` em `.env` e suba novamente. Use o novo endereço de loopback. |
| Arquivo SQL inacessível | Confira compartilhamento de arquivos do Docker Desktop e se o checkout está em disco local. Mantenha o bind de bootstrap somente leitura. |
| Edição sem recarga | Mantenha `docker compose watch` ativo. Em checkout sincronizado ou remoto, teste um diretório local. Use `docker compose up -d --build` para reconstruir. |
| Saúde retorna 503 | Confira `docker compose ps`, logs do backend e do banco e senhas do volume existente. O PostgreSQL só executa o bootstrap na inicialização de um volume vazio. Edite senhas de bancos existentes por operação administrativa planejada antes de ajustar o `.env`. |
| Build falha no primeiro uso | Confira acesso a Docker Hub, GHCR, PyPI e npm. Compare os manifestos e os lockfiles antes de alterar a arquitetura. |

## Limites e próxima etapa

Este ambiente usa HTTP no loopback e SCRAM na rede interna do banco.
Há autorização por proprietário e RLS para o domínio pessoal. A operação com
dados reais requer TLS conforme a topologia, proteção de backups e políticas
de retenção e recuperação. O acesso remoto e a hospedagem definitiva continuam
pendentes. Os manifestos incluem AMD64 e ARM64. Faltam execuções no macOS Intel,
Apple Silicon e Windows 10.

A demonstração da Etapa 06 compara duas contas com dificuldades diferentes
em alemão. O estudante pode justificar a sugestão pelas evidências, praticar,
corrigir a estimativa e retirar tópicos da personalização. Extensão,
integrações externas, OCR e pronúncia permanecem no roadmap.
[Autorização no banco](docs/security/autorizacao-rls.md) ·
[Regras do MVP](docs/requirements/regras-mvp.md).
