# LinguaHub

**Seu aprendizado, conectado.**

O LinguaHub reúne anotações, dificuldades, cartões e atividades de estudo em
um histórico privado. Um erro registrado pode ser ligado a um tópico
gramatical, consultado com fontes e transformado em um cartão de revisão.
O objetivo é tornar esse percurso rastreável e ajudar o estudante a decidir
o que praticar em seguida.

MVP acadêmico de Engenharia da Computação da FACAMP, desenvolvido para a
disciplina de Tratamento e Armazenamento da Informação. O piloto traz 25
tópicos de alemão em faixas provisórias A1–A2. O fluxo convencional funciona
localmente. A explicação e a revisão textual por IA usam Ollama opcional.

![Visão geral do LinguaHub com dados fictícios](docs/evidence/screenshots/etapa-04-1-paleta/dashboard-1440.png)

*Visão geral registrada no Chromium durante a Etapa 04.1.*

## Sumário

- [Funcionalidades](#funcionalidades)
- [Arquitetura e tecnologias](#arquitetura-e-tecnologias)
- [Pré-requisitos](#pré-requisitos)
- [Instalação](#instalação)
- [Inteligência artificial opcional](#inteligência-artificial-opcional)
- [Como usar](#como-usar)
- [Demonstração acadêmica](#demonstração-acadêmica)
- [Testes, segurança e manutenção](#testes-segurança-e-manutenção)
- [Documentação complementar](#documentação-complementar)

## Funcionalidades

| Área | O que está disponível |
| --- | --- |
| Central de estudos | Visão geral, objetivo atual, próximas atividades e fila de revisão. |
| Meus idiomas e biblioteca | Inscrição, meta, nível autodeclarado e consulta ao currículo, exemplos e pré-requisitos do piloto alemão. |
| Caderno e dificuldades | Notas privadas, registro manual de erros, classificação e vínculo a tópicos. |
| Flashcards | Baralhos, cartões próprios ou derivados de notas e erros, fila e revisão espaçada. |
| Progresso | Contagens, recorrências, revisões e minutos por origem, incluindo sessões externas registradas manualmente. |
| Aprendizagem adaptativa | Diagnóstico com regras locais, recomendações explicáveis, 17 exercícios autorais e controle da memória individual. |
| Tutor RAG e escrita | Com Ollama ativo, explicação contextual com fontes, classificação assistida e revisão de até 480 caracteres em alemão. |
| Companion | Consulta rápida dentro do aplicativo, com operações manuais e ações para enviar conteúdo a uma nota, dificuldade ou cartão mediante confirmação. |

Extensão Chrome, sincronização automática com plataformas externas, OCR,
reconhecimento de fala, pronúncia e avaliação automática do CEFR ficam no backlog.

## Arquitetura e tecnologias

```mermaid
flowchart LR
  U[Navegador] -->|HTTP no loopback| V[React e proxy Vite]
  V -->|Caminhos /api| A[FastAPI]
  A -->|Rede storage interna| P[(PostgreSQL e pgvector)]
  M[Alembic e carga de dados] --> P
  A -->|Rede inference interna| O[Ollama opcional]
```

| Tecnologia | Versão adotada | Responsabilidade |
| --- | --- | --- |
| Node.js, React, Vite e TypeScript | 22.23.5, 19.3.1, 8.4.0 e 6.0.3 | Interface, navegação e proxy local. |
| Python e FastAPI | 3.11.18 e 0.165.0 | Autenticação, regras de estudo e contratos da API. |
| PostgreSQL, pgvector e Alembic | PostgreSQL 17, pgvector 0.8.7, schema até `0007` | Dados relacionais, isolamento por linha, vetores e migrations. |
| Ollama, Qwen3 e Qwen3 Embedding | 0.40.19, `qwen3:4b` e `qwen3-embedding:0.6b-q8_0` | Geração local e recuperação vetorial de 1.024 dimensões. |

O Compose integra os serviços. Os lockfiles `backend/uv.lock` e
`frontend/package-lock.json` fixam as dependências. PostgreSQL e Ollama
ficam sem porta publicada. [Arquitetura do ambiente](docs/architecture/ambiente.md).

## Pré-requisitos

| Requisito | Orientação |
| --- | --- |
| Acesso ao código | Git e uma conta autorizada no repositório privado. |
| Containers | Docker Engine com containers Linux e Compose 2.22+ recomendado. A auditoria final usou Docker Desktop e Compose 5.5.1. |
| Scripts do host | Python 3.11 ou posterior. No macOS, substitua `python` por `python3` se esse for o executável instalado. |
| Rede e espaço | A primeira construção precisa dos registros de imagens e dependências. Os pesos opcionais somam cerca de 3,1 GB, além das imagens, volumes e cache. |
| Inferência | GPU é opcional. Em um ensaio por CPU, o processo Ollama atingiu 4,26 GiB no container. Reserve memória também para Docker, banco e navegador. [Ambiente e medições](docs/evidence/etapa-05.md#modelos-e-hardware). |

O fluxo foi validado no Windows 11 com containers Linux. No Windows, habilite
virtualização e use o backend Linux do Docker Desktop. macOS Intel e Apple
Silicon são plataformas pretendidas, com imagens AMD64 e ARM64. A execução
nativa no macOS e no Windows 10 permanece sem validação.
[Docker Desktop no Windows](https://docs.docker.com/desktop/setup/install/windows-install/) ·
[Docker Desktop no macOS](https://docs.docker.com/desktop/setup/install/mac-install/).

<a name="primeira-execução"></a>

## Instalação

1. **Verifique as ferramentas.** Execute em um terminal.

   ```bash
   git --version
   docker info
   docker compose version
   python --version
   ```

2. **Clone a branch de entrega** com a conta autorizada e entre na raiz do projeto.
   Os demais comandos deste README usam essa raiz, salvo indicação.

   ```bash
   git clone --branch codex/etapa-09-final https://github.com/KaiFlame/linguahub.git
   cd linguahub
   git log -1 --oneline
   ```

3. **Crie o ambiente local, valide o Compose e inicialize o banco.** O script
   gera senhas distintas em `.env`. A validação silenciosa evita imprimir
   valores de configuração. O bootstrap cria a role de autenticação em um
   volume novo.

   ```bash
   python scripts/setup_env.py
   docker compose config --quiet
   docker compose up -d --wait database
   ```

   Se estiver reutilizando um volume anterior à role de autenticação, execute
   `python scripts/provision_auth.py` após iniciar `database` e antes de migrar.
   O comando cria a role quando ausente e reaplica os grants básicos. Senhas
   de roles já existentes são mantidas. Em projeto nomeado com `.env` padrão,
   acrescente `--project NOME` ao script.

4. **Aplique as migrations, importe o currículo e inicie a aplicação.** A
   importação lê o JSON versionado como UTF-8. A forma abaixo funciona em
   PowerShell e em terminais macOS, enviando o arquivo pela entrada padrão.

   ```bash
   docker compose run --rm --build migrate
   python -c "from pathlib import Path; import subprocess; subprocess.run(['docker','compose','run','--rm','-T','migrate','python','-m','app.curriculum_import'], input=Path('data/curriculum/de-a1-a2.json').read_bytes(), check=True)"
   docker compose up -d --build --wait
   docker compose ps
   ```

5. **Abra a interface** em [127.0.0.1:5173](http://127.0.0.1:5173).
   A [saúde da API](http://127.0.0.1:8000/api/health) deve retornar HTTP 200.
   O [contrato OpenAPI](http://127.0.0.1:8000/api/openapi.json) pode ser
   consultado quando a API estiver em execução.

## Inteligência artificial opcional

A biblioteca curricular, a revisão espaçada, o progresso, os exercícios
determinísticos e as operações manuais funcionam com a stack convencional.
Ative a inferência para obter explicações fundamentadas, sugestões por modelo
e revisão de escrita.

1. **Prepare os pesos uma vez.** Se o volume `linguahub-rag-models` já
   contiver os dois modelos, avance para o passo seguinte. A imagem está
   fixada pelo digest usado na validação. Aguarde `ollama list` responder
   antes de iniciar os downloads.

   ```bash
   docker volume create linguahub-rag-models
   docker run -d --rm --name linguahub-model-download -e OLLAMA_NO_CLOUD=1 -v linguahub-rag-models:/root/.ollama ollama/ollama:0.40.19@sha256:7e8c7ba387b11b09dcce1eff1118b1ab433564ed263434a7730c209f2ee346f4
   docker exec linguahub-model-download ollama list
   docker exec linguahub-model-download ollama pull qwen3-embedding:0.6b-q8_0
   docker exec linguahub-model-download ollama pull qwen3:4b
   docker stop linguahub-model-download
   ```

2. **Ative o overlay, confira os pesos e indexe o corpus.** O importador
   preserva a proveniência e reaproveita embeddings atuais do mesmo modelo.
   No piloto foram importados 25 documentos e gerados 25 vetores.

   ```bash
   docker compose -f compose.yaml -f compose.rag.yaml config --quiet
   docker compose -f compose.yaml -f compose.rag.yaml up -d --wait ollama backend frontend
   docker compose -f compose.yaml -f compose.rag.yaml exec -T ollama ollama list
   docker compose -f compose.yaml -f compose.rag.yaml run --rm migrate python -m app.knowledge_import --embeddings
   ```

3. **Faça a primeira consulta.** Após entrar e selecionar alemão, abra o tutor.
   Pergunte por que se escreve `Ich fahre mit dem Zug` e confira as referências.
   A inferência por CPU pode levar dezenas de segundos. Na Etapa 09, os exemplos
   medidos levaram 19,10 s no tutor e 27,99 s na escrita, apenas para geração.
   [Fontes, modelos e avaliação](docs/evidence/etapa-05.md) ·
   [Medições finais](docs/evidence/etapa-09.md).

## Como usar

1. **Crie uma conta e entre.** Em **Meus idiomas**, adicione **Alemão**.
   Informe o nível que você se atribui e um objetivo, por exemplo,
   “descrever deslocamentos cotidianos”. O nível é autodeclarado.
2. **Consulte o currículo.** Em **Biblioteca**, escolha um tópico e veja a
   regra, os exemplos, os pré-requisitos e a fonte, quando disponível.
3. **Use o caderno.** Em **Caderno e dificuldades**, crie uma nota para
   guardar uma regra ou síntese. Em **Histórico de erros**, registre
   `Ich fahre mit den Zug.`, corrija para `Ich fahre mit dem Zug.`, indique
   a origem do exemplo e associe **Uso de mit com dativo**.
4. **Consulte o tutor.** Na dificuldade, use **Explicar com IA**. Leia a
   explicação e abra a referência recuperada para conferir a regra.
5. **Transforme o erro em prática.** Escolha **Criar flashcard**, selecione
   um baralho e confirme. Em **Flashcards → Para revisar**, revele a resposta
   e avalie a lembrança. O servidor registra o histórico e a próxima data.
6. **Acompanhe e ajuste.** Abra **Progresso** para consultar atividades e
   recorrências por período. Na **Visão geral → Abrir meu plano**, veja a
   justificativa da recomendação e pratique um exercício quando disponível.
   Em **Perfil de aprendizagem**, ajuste preferências, corrija ou retire
   uma estimativa e controle a personalização.
7. **Consulte sem sair do contexto.** Abra o **Companion** ou o atalho
   **Consulta** no mobile, digite ou cole um trecho e escolha uma ação.
   A gravação depende da sua confirmação.
8. **Revise um texto.** Abra **Laboratório de escrita** pelo Companion ou
   pelo tutor, envie até 480 caracteres em alemão e compare original e
   prévia. Confira as referências das alterações e, se desejar, confirme
   uma anotação, cartão ou dificuldade.

Recarregar a página exige novo login. Os registros confirmados continuam no
banco. [Telas e fluxos no relatório](docs/RELATORIO_FINAL_LINGUAHUB.md#9-implementação-e-interface).

## Demonstração acadêmica

Siga o [roteiro de três minutos](docs/ROTEIRO_DEMONSTRACAO.md), que usa um
projeto Compose separado com volume próprio. Depois de iniciar a stack
escolhida, `python scripts/demo_data.py` prepara duas contas fictícias
inscritas em alemão. O script mantém senhas locais em
`.secrets/etapa-02-demo.json`. Use `--url http://127.0.0.1:8001` se a API
da demonstração estiver nessa porta. Abra a interface com `?demonstracao=1`
para trabalhar com a indicação visual de demonstração.

Sem Ollama, consulte a fonte pela biblioteca, confirme a correção manual e
prossiga com cartão, revisão, progresso e plano.

<a name="verificações"></a>

## Testes, segurança e manutenção

A Etapa 09 aprovou 27 testes unitários e 13 grupos de navegador no Chromium.
Foram exercitados migrations, isolamento entre contas, reenvios, recuperação
do banco e os fluxos reais com IA. O ensaio da aprendizagem levou 15,21 s
até a API restaurada e RLS conferidas. [Resultados e limites](docs/evidence/etapa-09.md).

Execute apenas as verificações relevantes para a alteração:

| Objetivo | Comando a partir da raiz |
| --- | --- |
| Infraestrutura e backend | `python scripts/smoke.py` · `python scripts/verify_learning.py` |
| Navegador | `python scripts/verify_frontend.py` |
| Currículo, RAG e adaptação | `python scripts/verify_curriculum.py` · `python -X utf8 scripts/verify_rag.py --models` · `python scripts/verify_adaptive.py` |
| Companion e escrita | `python -X utf8 scripts/verify_companion.py` · `python -X utf8 scripts/verify_writing.py` |

O navegador automatizado requer Node, o módulo Playwright e seu Chromium
ou um executável indicado por `LINGUAHUB_BROWSER_PATH`. Quando o módulo
estiver fora do caminho padrão, use `LINGUAHUB_PLAYWRIGHT_DIR`. Os scripts
de Companion e escrita aceitam `--offline-only`. Para lint, tipagem,
auditorias e build consulte o [workflow versionado](.github/workflows/quality.yaml)
e os [comandos da Etapa 09](docs/evidence/etapa-09.md#testes-finais-observados).

### Backup e restauração

```bash
python scripts/db_archive.py backup backups/local-001.dump
python scripts/db_archive.py restore backups/local-001.dump
```

A gravação exige caminho novo. O restore informa o nome de um novo projeto
Compose. Confirme o estado com `docker compose -p NOME_DO_RESTORE ps` e
mantenha o banco de origem intacto. Para um backup de projeto nomeado com
`.env` padrão, use `--project NOME` no comando de backup. O dump guarda a
base e seus dados. Roles globais e credenciais são provisionadas no destino.
Use dumps confiáveis, com proteção apropriada do arquivo e do acesso ao host.
[Recuperação e riscos](docs/security/20-questoes.md).

### Atualizar e encerrar

Antes de atualizar um ambiente existente, exporte um backup. Na branch de
entrega, use `git pull --ff-only`, aplique `docker compose run --rm --build
migrate` e suba novamente com `docker compose up -d --build --wait`. Se usar
a IA, mantenha os mesmos arquivos Compose e reimporte o corpus quando
houver atualização de conteúdo ou de modelo.

Para parar mantendo os dados, use `docker compose down`. Com IA, execute
`docker compose -f compose.yaml -f compose.rag.yaml down`. Em um projeto
nomeado, mantenha o mesmo `-p` e, se usado, o mesmo `--env-file`.

A instalação de referência usa HTTP no loopback, SCRAM na rede interna e
isolamento por proprietário e RLS. TLS, proteção em repouso e governança
de dados reais exigem validação antes de uso operacional.

### Problemas comuns

| Sintoma | O que conferir |
| --- | --- |
| Docker inacessível | Abra o Docker Desktop, aguarde o motor Linux e verifique `docker info`. |
| Porta ocupada | Altere só `FRONTEND_PORT` e `BACKEND_PORT` no ambiente usado pelo projeto. Atualize os endereços e a URL do script de demonstração. |
| API 503 ou credencial rejeitada | Confira `docker compose ps`, `docker compose logs backend database` e se o volume corresponde às senhas do ambiente. Em volume antigo, confira a role de autenticação. |
| Tutor sem fontes ou indisponível | Confira o serviço Ollama, os modelos em `ollama list`, a importação do corpus com embeddings e o tópico selecionado. |
| Build falha no primeiro uso | Confira acesso a Docker Hub, GHCR, PyPI e npm, além de espaço livre para cache e volumes. |

## Documentação complementar

- [Relatório técnico geral](docs/RELATORIO_FINAL_LINGUAHUB.md) e [limitações](docs/RELATORIO_FINAL_LINGUAHUB.md#14-limitações-e-trabalhos-futuros).
- [Arquitetura](docs/architecture/ambiente.md), [modelo de dados](docs/architecture/modelo-dados.md), [consultas](docs/architecture/consultas.md) e [API](docs/architecture/api.md).
- [Matriz das 20 questões de segurança](docs/security/20-questoes.md) e [RLS](docs/security/autorizacao-rls.md).
- [Fontes linguísticas](data/curriculum/README.md) e [identidade visual](docs/architecture/identidade-visual.md).
- [Roteiro de demonstração](docs/ROTEIRO_DEMONSTRACAO.md), [histórico de etapas](docs/RELATORIO_FINAL_LINGUAHUB.md#12-histórico-de-desenvolvimento) e [consolidação da entrega](docs/evidence/etapa-09-1.md).
