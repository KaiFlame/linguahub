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

## Integração futura de IA

A API poderá chamar um runtime de inferência por uma URL configurada. O
servidor pode residir no host ou em outra máquina autorizada. Um serviço de
inferência em Compose poderá ficar em perfil opcional após a validação de
hardware. Mantenha timeouts, falhas explícitas e privacidade do contexto.
Autorize fontes e memória do aluno antes da recuperação e valide licença,
idiomas, dimensão, desempenho e precisão do modelo de embeddings antes de
indexar documentos.

Em Apple Silicon, avalie Ollama nativo para medir a aceleração Metal e a
memória compartilhada. Em um Mac Intel, verifique suporte atual do runtime e
meça inferência em CPU ou use servidor separado. No Windows, compare o runtime
nativo com as alternativas compatíveis com GPU e drivers disponíveis. Em
Docker Desktop, um serviço futuro no host pode usar `host.docker.internal`
se o endereço de escuta e o firewall permitirem acesso pelos containers
autorizados. Para inferência remota, use endpoint protegido e autenticado.
[Ollama no macOS](https://docs.ollama.com/macos), [Ollama no Windows](https://docs.ollama.com/windows), [suporte a GPUs](https://docs.ollama.com/gpu), [rede do Docker Desktop](https://docs.docker.com/desktop/features/networking/).

O ambiente básico carrega somente frontend, API e PostgreSQL. A avaliação de
modelos cabe à etapa de IA. Consulte os [ADRs](../decisions/) para os
detalhes das escolhas desta etapa.
