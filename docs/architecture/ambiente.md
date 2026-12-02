# Arquitetura do ambiente de desenvolvimento

```mermaid
flowchart LR
    Host["Navegador no host"] -->|"127.0.0.1:5173"| Web["React / Vite"]
    Host -->|"127.0.0.1:8000"| API["FastAPI"]
    Web -->|"rede web / proxy /api"| API
    API -->|"rede storage / roles runtime e auth"| DB["PostgreSQL / pgvector"]
    Migration["Alembic sob demanda"] -->|"rede storage / role migradora"| DB
    DB --- Volume["Volume nomeado"]
```

O frontend e o backend rodam como usuários sem privilégios no container
com capacidades Linux removidas. O entrypoint oficial do PostgreSQL prepara o
volume e executa o servidor com o usuário do banco. O contexto de build de
cada aplicação só inclui os arquivos necessários. A pasta de referências
acadêmicas é externa a esses contextos.

## Interface de estudos

A Etapa 04 organiza o código React em componentes de uso comum, layout,
módulos de estudo, contratos TypeScript e serviços. O navegador fala com a API
pelo caminho relativo `/api`, encaminhado pelo Vite na rede `web`. O banco
continua acessível pelos serviços autorizados na rede `storage`. O contrato
da aplicação é servido em `/api/openapi.json`.

O Bearer fica em memória pelo tempo de vida da sessão. Logout, expiração e
troca de conta descartam a árvore autenticada, os rascunhos e as requisições
pendentes. Na troca de idioma, as consultas anteriores são canceladas e os
controles passam a usar os dados do idioma ativo. O navegador pede novo login
após recarregar. O modo de desenvolvimento usa HTTP no loopback. [Contrato da API](api.md) · [Segurança do ambiente](../security/20-questoes.md).

Nos formulários de criação, o cliente conserva a chave de idempotência ao
reenviar a mesma intenção. A interface de revisão conserva o `event_id` da
avaliação durante a tentativa e o reenvio. A API calcula o próximo agendamento.
Quando se recarrega a página enquanto um envio está pendente, confira a lista
ou o histórico após autenticar antes de iniciar a ação novamente.

### Identidade visual

A paleta **Rose Quartz Evening** passa a ser a referência de marca da Etapa 04
e prevalece sobre a paleta verde do protótipo conceitual. O protótipo orienta a
organização das jornadas. A inscrição é determinada pelo catálogo da API. A
interface distingue o objetivo e o nível autodeclarado, o currículo e o
progresso observado. A biblioteca e o tutor reutilizam os componentes e a
paleta. Extensão, OCR e conectores ficam no roadmap.
[Identidade visual, tokens e componentes](identidade-visual.md).

## Inferência local opcional

A Etapa 05 conecta FastAPI ao Ollama por `compose.rag.yaml`. O runtime tem uma
rede Docker interna, sem porta publicada. A configuração limita fila e
concorrência. O corpus compartilhado usa pgvector no PostgreSQL existente e o
contexto privado é autorizado sob RLS antes da consulta ao modelo. A consulta
responde explicitamente se faltam fontes ou o runtime está indisponível.
O Compose principal inicia sem o overlay. [Execução e avaliação](../evidence/etapa-05.md).

Em Apple Silicon, avalie Ollama nativo para medir a aceleração Metal e a
memória compartilhada. Em um Mac Intel, verifique suporte atual do runtime e
meça inferência em CPU ou use servidor separado. No Windows, compare o runtime
nativo com as alternativas compatíveis com GPU e drivers disponíveis. Em
Docker Desktop, um serviço local no host pode usar `host.docker.internal`
se o endereço de escuta e o firewall permitirem acesso pelos containers
autorizados. Inferência remota dependerá de uma decisão explícita, com
transporte protegido e autenticação, antes de mudar a lista de destinos locais.
[Ollama no macOS](https://docs.ollama.com/macos), [Ollama no Windows](https://docs.ollama.com/windows), [suporte a GPUs](https://docs.ollama.com/gpu), [rede do Docker Desktop](https://docs.docker.com/desktop/features/networking/).

O ambiente básico carrega frontend, API e PostgreSQL. Consulte os
[ADRs](../decisions/) para os detalhes das escolhas de infraestrutura.
