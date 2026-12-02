# Etapa 09.1 — Documentação e entrega acadêmica

**Data** — 02/12/2026. **Base** — `6ea3443` na branch
`codex/etapa-09-final`, com código auditado em `53ff3cc`.
As alterações desta etapa são documentais.

## Revisão

- O [README](../../README.md) passou a orientar o primeiro acesso ao
  repositório privado, a instalação, o uso convencional, a IA opcional
  e a manutenção. O [roteiro](../ROTEIRO_DEMONSTRACAO.md) inclui um
  projeto separado com portas alternativas e contas fictícias.
- O [relatório](../RELATORIO_FINAL_LINGUAHUB.md) detalha requisitos,
  módulos, 25 tabelas, 13 delas sob RLS, regras adaptativas,
  resultados e histórico. Os números de desempenho continuam associados
  às etapas e fixtures originais. A [matriz de segurança](../security/20-questoes.md)
  mantém os controles e riscos descritos na auditoria.
- O código de aplicação, as migrations, os lockfiles e a organização dos
  scripts foram conferidos. A Memória Mestra permanece local. O guia
  acadêmico separado e o template oficial continuam sem cópia localizada
  nas referências disponíveis.
- Foram reaproveitadas capturas reais de Visão geral, Tutor e perfil de
  aprendizagem. Companion e escrita mantêm a evidência de navegação
  registrada nas Etapas [07](etapa-07.md) e [08](etapa-08.md).

## Verificação adicional

O ensaio usou uma cópia exportada do Git, no Windows com Docker Engine
29.8.0 e Compose 5.5.1. Foram usados dois projetos descartáveis com
arquivos de ambiente independentes, portas de loopback alocadas pelo
Docker e dados fictícios.

| Checagem | Resultado |
| --- | --- |
| Ambiente, Compose e migrations | Ambiente gerado, Compose base validado, migrations aplicadas em volumes novos e saúde HTTP 200 diretamente e pelo proxy Vite. A sequência iniciou com o bootstrap automático do PostgreSQL. |
| Provisionamento | `02-provision-auth.sql` roda no bootstrap do volume vazio. A reaplicação do mesmo procedimento pelo script em um dos projetos preservou o login. A leitura do SQL confirmou criação condicional e reaplicação dos grants sem rotação de senha. |
| Currículo e contas | 25 tópicos em cada banco. Cada projeto executou `demo_data.py --url` duas vezes na própria porta, com login válido. Os quatro IDs de conta eram distintos e a nota criada na primeira stack ficou fora da segunda. |
| Overlay e corpus | Compose com overlay validado. Ollama listou os dois pesos já instalados. A ingestão conferiu 25 documentos e gerou 25 vetores de 1.024 dimensões no banco descartável. |
| Encerramento do ensaio | Os dois projetos descartáveis foram encerrados. O teste temporário devolveu erro ao tentar remover seu diretório ainda em uso como pasta corrente no Windows, depois de concluir as verificações. Esse passo fazia parte do ensaio, fora do produto. |

O ensaio foi direcionado à instalação e ao provisionamento. Os cenários
unitários, funcionais, de recuperação e de inferência da
[Etapa 09](etapa-09.md) continuam como evidência da auditoria.

A conferência da documentação cobre links relativos, âncoras, arquivos de
imagem e a estrutura dos blocos Mermaid. As âncoras antigas do README
foram preservadas para manter os links dos relatórios anteriores.
O inventário do diagrama e do dicionário foi comparado às migrations.

## Revisão do envio

O repositório `KaiFlame/linguahub` foi verificado pela API do GitHub,
com visibilidade privada e permissão de escrita. Antes do envio, a
`main` remota apontava para `b2ed186`, a referência da Etapa 01. A
entrega usa a [branch final](https://github.com/KaiFlame/linguahub/tree/codex/etapa-09-final)
e a referência acadêmica `v1.0.0-mvp`. A correspondência do checkout
com o remoto é conferível com:

```bash
git rev-parse HEAD
git ls-remote origin refs/heads/codex/etapa-09-final
git ls-remote origin refs/tags/v1.0.0-mvp 'refs/tags/v1.0.0-mvp^{}'
```

O envio inclui o conteúdo versionado da branch. A nota particular, os
originais de referência, os arquivos `.env`, credenciais, dumps, pesos
locais e logs ficaram fora da seleção. Gitleaks conferiu 25 commits
anteriores e o diff da entrega. Uma ocorrência inicial confundiu o nome
público do destino com uma chave. A redação foi ajustada antes da
varredura final. Permanecem pendentes a avaliação
pedagógica mais ampla, a CI hospedada, a validação em macOS nativo,
leitores de tela e os controles de implantação para uso com dados reais.
