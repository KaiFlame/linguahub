# Etapa 06 — Aprendizagem adaptativa

Execução em 02/12/2026 na branch `feat/etapa-06-adaptive-learning`, a partir
de `774afe2`. A Etapa 05 entregou 25 tópicos piloto de alemão A1–A2, corpus no
PostgreSQL, busca vetorial e tutor local com citações conferidas no servidor.
O relatório anterior registra oscilações gramaticais apesar de citações
válidas. A validação pedagógica continua parcial. Foram mantidos o corpus, o
Qwen3 Embedding, o Qwen3 4B, o Ollama e a identidade Rose Quartz Evening.
[Evidências da Etapa 05](etapa-05.md) ·
[Grimm Grammar](https://coerll.utexas.edu/coerll/oer/grimm-grammar/) ·
[Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B) ·
[Saídas estruturadas do Ollama](https://docs.ollama.com/capabilities/structured-outputs).

Os commits técnicos são `3e302ef` para backend e migração e `854a83e`
para interface e testes integrados. A atualização da Memória Mestra foi
feita na cópia local do projeto.

## 06A — Memória individual

A revisão Alembic `0007` acrescenta preferências, memória de tópicos,
recomendações e tentativas. Os fatos continuam nas tabelas de inscrições,
erros, revisões e sessões. Interesses e prioridade são declarações do
estudante. A estimativa é uma inferência sobre as evidências que chegaram ao
servidor. A tela identifica a origem, exibe a data e permite correção.

Nas operações explícitas de planejamento e registro de exercício, a API
guarda um resumo da evidência usada quando há dados, com origem e data. A
leitura do perfil considera a janela atual, inclusive quando o resumo salvo
foi produzido em uma janela anterior. A remoção limpa a estimativa e o
resumo. Uma marca de exclusão evita reconstrução automática e o tópico
sai do plano. O estudante pode corrigir novamente para retomar o uso.
O histórico de recomendações anteriores representa decisões já tomadas.
[Modelo de dados](../architecture/modelo-dados.md).

## 06B — Diagnóstico e estimativa

O diagnóstico agrupa ocorrências por tópico, classificação, origem e data,
em janelas de 7 a 90 dias. O perfil considera 30 dias. Para reduzir o peso de
repetições, usa a última resposta por questão e a última revisão por cartão.
Um cartão contribui para o tópico do erro ao qual está vinculado. Nas
revisões, `good` e `easy` contam como evidência favorável.

| Estado | Regra aplicada em ordem |
| --- | --- |
| Dificuldade identificada | Pelo menos dois erros registrados ou duas evidências desfavoráveis. |
| Evidências consistentes | Quatro ou mais acertos em pelo menos dois dias UTC, com zero erros e zero evidências desfavoráveis na janela. |
| Em consolidação | Dois ou mais acertos, em número superior à soma de erros e evidências desfavoráveis. |
| Em aprendizagem | Ao menos uma evidência quando os critérios acima ainda estão em aberto. |
| Sem evidências suficientes | Nenhum evento elegível na janela. |

As condições são heurísticas documentadas. A ausência de erros não basta
para elevar o estado. Uma correção do estudante é identificada como
declaração individual. As faixas curriculares e o nível autodeclarado são
metadados separados da estimativa.

## 06C — Serviços e ciclo adaptativo

```mermaid
flowchart LR
    A[Estudante autenticado e idioma] --> B[Contexto transacional e RLS]
    B --> C[Intenção tipada]
    C --> D[Gramática via RAG existente]
    C --> E[Diagnóstico de dificuldades]
    C --> F[Prática, revisão e planejamento]
    D --> G[Ollama local e referências]
    E -. Opção explícita .-> G
    F --> H[Histórico, currículo e memória]
    H --> I[Proposta explicada]
    I --> J[Decisão e tentativa do estudante]
    J --> H
```

- **Gramática.** A ação tipada encaminha ao tutor RAG da Etapa 05.
- **Diagnóstico.** Regras locais sugerem classificação para dois padrões
  iniciais, `mit` e ordem com `weil`. O modelo opcional recebe a dificuldade
  selecionada e títulos do currículo. O servidor valida identificador,
  classificação e consistência com a regra aplicável. A interface apenas
  preenche os campos para conferência antes da gravação.
- **Revisão.** Usa cartões vencidos vinculados ao tópico e pode oferecer um
  exercício ou preparar um cartão a partir de erro próprio. A criação segue
  o fluxo de confirmação existente. O agendamento dos cartões permanece no
  algoritmo anterior.
- **Planejamento.** A ordenação considera a prioridade declarada, cartões
  vencidos, recorrência, termos do objetivo e interesses, e a faixa
  autodeclarada. Evidências e contagem de atividades aparecem no plano.
  Novos estudos exigem pré-requisitos em consolidação ou consistentes.
  Revisões de material já registrado continuam disponíveis. O estudante
  pode explorar a trilha por iniciativa própria.

Gravar o plano exige uma ação. A mesma assinatura reaproveita a recomendação.
Ao pedir outra, a combinação ignorada de tipo e tópico sai das futuras
sugestões do idioma. Uma tentativa confirmada conclui uma recomendação aceita
de prática para o mesmo tópico. A faixa, a competência e a referência vêm
do currículo existente. [Contrato OpenAPI](../architecture/api.md).

As 17 questões autorais de lacuna têm alternativas e correção inequívoca.
O sistema escolhe primeiro uma questão ainda sem tentativa e depois a menos
recentemente respondida. A tentativa registra opção, resultado e data. O
identificador do evento impede duplicação, inclusive com solicitações
concorrentes. O catálogo cobre 11 tópicos do piloto e vincula cada questão
à versão e à fonte da regra. A seleção é determinística.

## 06D — Interface, segurança e reprodução

Visão geral exibe a sugestão e sua justificativa. O perfil é acessível pelo
menu de conta e por **Meus idiomas**. A trilha mostra pré-requisitos,
estimativa e evidências. O histórico de erros oferece diagnóstico contextual.
O tutor abre o plano dentro da navegação existente.

O navegador mantém Bearer em memória. FastAPI deriva a identidade da sessão,
valida objeto e idioma antes de montar o contexto e usa as mesmas roles do
MVP. O Ollama recebe somente trechos delimitados do erro quando solicitado.
Padrões explícitos de instrução são filtrados e o JSON de saída tem formato
limitado. As rotinas convencionais usam zero chamadas de chat. Logs usam o
identificador da requisição e o resultado da ação.
[Autorização e RLS](../security/autorizacao-rls.md).

Use o currículo importado conforme o [procedimento da Etapa 05](etapa-05.md)
e aplique `docker compose run --rm --build migrate`. Para reproduzir a
verificação com contas fictícias, configure o Playwright conforme o README:

```bash
python scripts/verify_adaptive.py
python -X utf8 scripts/verify_adaptive.py --models --screenshots docs/evidence/local/etapa-06
```

A segunda execução reutiliza os pesos preparados na Etapa 05. A opção
`--models` acrescenta dois pedidos reais de chat, além da preparação dos
embeddings do corpus de teste.

## Resultados locais

| Verificação | Resultado observado |
| --- | --- |
| `python scripts/verify_learning.py` | Migrations e dados existentes preservados. Cadastro, jornada, idempotência, 13 tabelas sob RLS e restore com API e RLS em 14,62 s. |
| `python scripts/verify_adaptive.py --models` | Personalização de duas contas, correção e exclusão da memória, acesso entre contas rejeitado, opt-out, tentativas idempotentes e pré-requisitos exercitados. Restore com API e RLS das tabelas adaptativas em **13,45 s**. |
| `python scripts/verify_adaptive.py --models --screenshots docs/evidence/local/etapa-06` | Chromium confirmou o plano, a gravação e correção de uma questão e a atualização do perfil. Verificou 1440, 390 e 320 px, Enter no tópico e Escape com retorno de foco. O restore desta execução parou na validação do prefixo. O ensaio sem nova captura concluiu o restore. |
| `python scripts/verify_frontend.py` | Os 13 grupos de regressão passaram no Chromium 158, incluindo sessão, troca de conta e idioma, revisão concorrente e persistência. |
| `python scripts/smoke.py` | Frontend e proxy, rede interna, roles, pgvector, persistência e restore da fixture de infraestrutura em 6,23 s. |
| Testes unitários | 25 testes passaram. O ensaio inclui estados de domínio, pré-requisitos, opt-out e saídas sintéticas inválidas do diagnóstico. |
| Ruff, mypy, Bandit, ESLint, Prettier, TypeScript e Vite | Verificações locais concluídas. |
| `pip-audit --strict` e `npm audit --audit-level=moderate` | As bases consultadas retornaram zero vulnerabilidades conhecidas nas dependências auditadas. |
| Gitleaks | O diff completo da etapa passou pela detecção local de segredos. |

### Personalização observada

| Conta fictícia | Evidência própria | Sugestão observada |
| --- | --- | --- |
| A | Dois erros e um cartão disponível no tópico de `mit` | Revisar **Uso de mit com dativo** |
| B | Dois erros e um cartão disponível no tópico de `weil` | Revisar **Orações causais com weil** |

As duas respostas de plano foram medidas em 9,3 e 7,9 ms na API local.
A mudança de objetivo para estudo do dativo apareceu na justificativa
individual. Duas questões diferentes sobre gênero fizeram a estimativa
passar de insuficiente a aprendizagem e depois a consolidação. O tópico
dependente sobre artigos definidos passou a atender seu pré-requisito.

### Modelo e recursos

Foram feitas duas chamadas reais de chat com o Ollama local em CPU. No
diagnóstico, a resposta foi rejeitada pela validação em **8,71 s** e a API
preservou a sugestão fundamentada na regra. A resposta gramatical citou a
seção `cas_07`, com **115,6 ms** de recuperação e **16,60 s** de geração.
Em uma amostra após a chamada, o container reportou **4,979 GiB** de
memória de 15,49 GiB disponíveis e **160,45% de CPU**, com 100% equivalente
a uma CPU lógica. Esses valores são observações pontuais. Com inferência
desligada, o diagnóstico retornou estado de indisponibilidade e os fluxos
convencionais continuaram. Uma instrução inserida em erro fictício foi
recusada pelo filtro antes do envio ao modelo.

### Capturas

Capturas do Chromium no Windows 11, com dados fictícios.

- [Plano adaptativo em desktop](screenshots/etapa-06/plano-1440.png)
- [Questão e correção em celular](screenshots/etapa-06/exercicio-390.png)
- [Evidências e controle de memória em celular](screenshots/etapa-06/perfil-390.png)

A primeira regressão apontou que a prova anterior de RLS esperava nove
tabelas. A verificação passou a exigir as treze tabelas de domínio. O teste
do plano também foi ajustado para verificar a propriedade do erro mais
recente recomendado. O teste de teclado identificou a perda de foco quando
o botão de abertura era removido durante a atualização dos dados. A
interface preserva esse botão durante o carregamento. O primeiro ensaio de
restauração parou na proteção que exige um prefixo reservado para projetos
descartáveis. O script usa agora o prefixo reconhecido pelo utilitário.

## Limitações e recomendação

A personalização demonstra diferenças entre históricos da mesma língua.
A validação pedagógica permanece parcial. Inclui medir a proporção de
sugestões de diagnóstico utilizáveis em dados revisados, a abrangência
curricular e a resistência a instruções indiretas. O pareamento de termos
usa coincidência lexical e a memória de
revisões depende do vínculo documentado com o tópico. GitHub Actions
hospedado, Safari/macOS reais e leitores de tela seguem pendentes.

Antes da Etapa 07, recomenda-se revisar os exercícios e as propostas do
modelo com um avaliador de alemão e decidir quais eventos serão úteis para a
próxima integração. A classificação do modelo deve permanecer assistiva.
