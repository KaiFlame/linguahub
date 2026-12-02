# Etapa 05 — Currículo, biblioteca gramatical e tutor contextual

Execução em 02/12/2026 na branch `feat/etapa-05-curriculum-rag`, a partir de
`6759e1e`, versão local validada da Etapa 04.1. O mini-relatório local anterior
foi preservado. A referência acadêmica e técnica inclui a Memória Mestra, o
protótipo, o README, a documentação de segurança e as etapas anteriores.
[Histórico e paleta](etapa-04-1.md) · [Modelo de dados](../architecture/modelo-dados.md).

Os commits técnicos são `5c33d59` para currículo, `8da0bd1` para corpus e
recuperação e `365859e` para tutor, interface e testes. A atualização da
Memória Mestra foi feita na cópia local de trabalho.

## 05A — Curadoria de alemão A1–A2

O currículo 1.0.0 tem 25 tópicos. Cada um contém objetivo, categoria,
competência, faixa piloto provisória, pré-requisitos, exemplos, seção e estado
editorial. Artigos, gênero, plural, pronomes, conjugação, ordem, casos,
preposições, negação e construções frequentes compõem o piloto. As faixas
organizam a sequência proposta. As competências comunicativas do QECR são
uma referência distinta da gramática e as faixas aguardam revisão humana.

| Fonte consultada em 02/12/2026 | Autoria, edição e uso | Licença e tratamento |
| --- | --- | --- |
| [Grimm Grammar](https://coerll.utexas.edu/coerll/oer/grimm-grammar/) | Zsuzsanna Abrams, COERLL da University of Texas at Austin. Edição web sem número publicado. Fonte gramatical, com localização por seção. | A ficha institucional informa CC BY sem número de versão. O corpus guarda sínteses novas em alemão com exemplos originais, URL e atribuição. Mídia e exercícios estão fora do recorte. |
| [Deutsch im Blick](https://coerll.utexas.edu/dib/pdfs/DeutschImBlick-textbook.pdf#page=4) | COERLL e Department of Germanic Studies, University of Texas at Austin, 2ª edição, 2017. Usado para comparar o recorte introdutório. | CC BY 4.0 na edição consultada. Consulta bibliográfica. |
| [QECR e descritores](https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors) | Conselho da Europa, incluindo o Companion Volume de 2020. Referência às competências comunicativas. | Consulta bibliográfica sem ingestão de texto. |
| [Descrições de níveis de alemão](https://www.coe.int/en/web/common-european-framework-reference-languages/reference-level-descriptions-rlds-developed-so-far) | Registro do Conselho da Europa para *Profile deutsch*, Langenscheidt, 2005. | Consulta a metadados. A redistribuição da obra não foi verificada. |

O arquivo [de-a1-a2.json](../../data/curriculum/de-a1-a2.json) é validado antes
da gravação. O importador rejeita duplicatas, referências inválidas e ciclos,
verifica também as dependências já armazenadas e preserva os UUIDs históricos.
A migração `0005` passou sobre `0004`. Duas importações produziram os mesmos
25 tópicos e o teste confirmou escrita negada à role de estudante.

## 05B — Corpus e recuperação

```mermaid
flowchart LR
    A[Curadoria JSON] --> B[Validação e importação]
    B --> C[PostgreSQL com documentos, trechos e metadados]
    C --> D[Embeddings no Ollama local]
    D --> E[pgvector por digest e dimensão]
    Q[Pergunta autenticada] --> F[Filtros de idioma, tópico, fonte e versão]
    E --> F
    F --> G[Trechos recuperados]
    H[Histórico autorizado por RLS] --> I[Inferência local]
    G --> I
    I --> J[Resposta e referências conferidas]
```

A revisão `0006` adicionou documentos, trechos e vetores ao PostgreSQL. Cada
regra selecionada para o piloto é uma seção semântica curta. A normalização Unicode
preserva acentos e caracteres alemães. Conteúdo e metadados recebem checksum.
Uma alteração na mesma versão é rejeitada. O corpus tem leitura pelo aplicativo
e escrita pela role de migração. A segunda indexação criou **0** vetores novos
após a primeira criar **25**. O restore dos 25 documentos e vetores foi conferido
em **6,69 s** no ensaio de 05B. A busca por distância cosseno é exata para esse
volume, com filtro antes da comparação e sem índice aproximado.

### Modelos e hardware

Windows 11 build 26300, Intel Core i9-14900KF com 32 CPUs lógicas, 32 GiB de RAM
instalada e cerca de 15,5 GiB disponíveis ao Docker. A RTX 4070 SUPER reportou
12.282 MiB de VRAM, com 9.110 MiB livres no inventário. O volume C tinha cerca
de 139 GiB livres. O Compose de inferência foi exercitado por CPU. Durante uma
consulta, `docker stats --no-stream` mostrou 4,262 GiB de memória e 976,06% de
CPU no serviço Ollama, com 100% equivalente a uma CPU lógica. É uma amostra
pontual. O manifesto da imagem fixada ofereceu `linux/amd64` e `linux/arm64`.

| Uso | Escolha medida | Alternativas consideradas |
| --- | --- | --- |
| Embeddings | `qwen3-embedding:0.6b-q8_0`, `Q8_0`, 639 MB, 1024 dimensões, Apache 2.0, digest `ac6da0dfba84a81fdbfbaf330198c33cd77c4cdfc53e8bc50eb581914a15621d`. | Multilingual E5 Small com 384 dimensões e prefixos próprios reduz o vetor. Qwen3 Embedding 4B oferece 2560 dimensões e pesa 2,5 GB em Q4. O modelo de 0,6B foi escolhido pelo tamanho, suporte multilíngue e recuperação observada. |
| Geração | `qwen3:4b`, `Q4_K_M`, 2,5 GB, Apache 2.0, digest `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7`, contexto configurado de 4096, temperatura 0, resposta JSON e raciocínio desativado. | Qwen3 1,7B reduz memória e latência esperada. Qwen3 8B consome mais memória. A qualidade gramatical e a latência das alternativas ficaram sem medição. |

O runtime é Ollama `0.40.19` com imagem fixada por digest e `OLLAMA_NO_CLOUD=1`.
A troca de modelo exige nova indexação. O banco mantém as séries separadas por
tag, digest e dimensão. [Qwen3 Embedding](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B) ·
[Multilingual E5](https://huggingface.co/intfloat/multilingual-e5-small) ·
[Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B) · [Ollama local](https://docs.ollama.com/faq).

### Avaliação da recuperação

O conjunto [evaluation-de.json](../../data/curriculum/evaluation-de.json) contém
12 perguntas, com respostas esperadas e localização. Dez têm um único alvo
gramatical definido e duas tratam de assuntos fora do corpus. Recall@4 conta
quantas consultas com referência esperada a recuperaram. MRR@4 usa a posição
recíproca do primeiro acerto, com zero para ausência. A latência inclui a API
de embeddings no modo vetorial. Os modos usaram as mesmas perguntas e o mesmo
corpus. Os critérios e a amostra são exploratórios.

| Modo | Recall@4 | MRR@4 | Perguntas fora do corpus sem candidatos | Mediana |
| --- | --- | --- | --- | --- |
| Texto nativo, união dos termos | 10/10 | 0,95 | 0/2 | 1,5 ms |
| Vetorial, distância cosseno até 0,62 | 10/10 | 1,00 | 2/2 | 65,5 ms |

A busca vetorial atende o tutor. A busca textual permaneceu como comparação
reproduzível. A amostra não demonstrou necessidade de fusão dos dois modos.

A avaliação opcional de geração aplica as mesmas perguntas ao tutor, sem
indicar o tópico ou a fonte esperada. O script imprime a resposta, o exemplo,
as seções efetivamente citadas, a referência esperada e tempos separados. O
critério automático verifica se a seção esperada está presente ou se ocorreu
abstenção em perguntas fora do corpus. A revisão linguística deve conferir
se a explicação identifica corretamente a regra, se o exemplo está correto
e se a resposta atribui apenas afirmações sustentadas pelas fontes.

Na execução final, a busca vetorial isolada repetiu Recall@4 de 10/10 e
MRR@4 de 1,00, com mediana de 65,9 ms. Na API, o tutor respondeu e citou a
seção esperada em **9 de 10** questões do escopo. As duas questões fora do
escopo retornaram evidência insuficiente sem chamar a geração. A recuperação
na API teve mediana de 108,3 ms nas 12 questões. As dez chamadas de geração
tiveram mediana de 13,83 s e faixa de 6,54 s a 51,40 s, incluindo a chamada
em que o modelo se absteve. Na consulta contextual separada, com erro e
histórico autorizados, foram 70,4 ms de recuperação e 18,49 s de geração.

## 05C — Tutor e segurança

**Meus idiomas** oferece biblioteca, pré-requisitos e tutor. Tópicos, notas e
erros podem abrir consultas contextualizadas. O estudante decide se a consulta
inclui objetivo e histórico recente. A API verifica propriedade, idioma e RLS
antes da recuperação. Nenhum vetor de dado pessoal é armazenado. As respostas
têm estado de evidência insuficiente ou indisponibilidade quando aplicável.
Salvar é uma operação confirmada nos fluxos existentes de notas e cartões.

O modelo recebe texto delimitado como dados, sem ferramentas. O serviço
descarta marcadores explícitos de instruções em trechos e confere os números
das referências escolhidas antes de devolver texto e metadados do banco.
O primeiro ensaio de geração descartou uma resposta ao conferir a citação
redigida pelo modelo. A versão final monta as citações com o trecho persistido.
Um ensaio intermediário citou a seção esperada em 4 de 10 perguntas do escopo.
Ao inspecionar uma pergunta fictícia, o modelo marcou insuficiência enquanto
devolvia explicação e uma referência válida. O contrato do modelo foi reduzido
a campos de texto e referências. A API decide o estado a partir de uma
explicação preenchida e referências conferidas.
O controle garante procedência, enquanto a relação entre cada frase da
explicação e a fonte requer revisão. Há limite de 8 KiB, 600 caracteres de
pergunta, quatro trechos, dois pedidos simultâneos por processo e timeout no
runtime. O Ollama padrão fica sem porta publicada em rede Docker interna.
[Autorização](../security/autorizacao-rls.md) · [Contrato da API](../architecture/api.md).

### Revisão das respostas

- Na consulta contextual “Por que se escreve *Ich fahre mit dem Zug* e não
  *mit den Zug*?”, o tutor explicou a regência de *mit* e a forma masculina
  singular *dem*, com a seção `cas_07`. A resposta ainda misturou o português
  com o termo *dative*. [Grimm Grammar, dativo](https://coerll.utexas.edu/gg/gr/cas_07.html).
- No acusativo, a resposta escolheu corretamente *den Bahnhof*, mas apresentou
  uma derivação incorreta, “der + en”. *Den* é a forma do artigo definido
  masculino no acusativo. [Grimm Grammar, acusativo](https://coerll.utexas.edu/gg/gr/cas_03.html).
- Na questão da negação, o exemplo *Ich habe kein Auto* estava correto, mas
  a explicação chamou *Auto* de masculino. O substantivo é neutro, *das Auto*.
  [Leibniz-Institut für Deutsche Sprache, gênero](https://grammis.ids-mannheim.de/systematische-grammatik/2263).
- Em *Kannst du mit mir kommen? Warum mir statt mich?*, o tutor se absteve
  apesar de a primeira posição da busca corresponder ao tópico esperado.

Essas observações conferem pontos específicos e deixam explícita a diferença
entre procedência da citação e correção da explicação. A revisão pedagógica
independente segue pendente.

### Capturas reais

Chrome no Windows 11, com dados fictícios, API FastAPI, PostgreSQL e Ollama no
Docker local. O tutor recuperou a seção `cas_07` após a abertura de uma
dificuldade no caderno.

- [Biblioteca gramatical, 1440 px](screenshots/etapa-05/biblioteca-1440.png)
- [Tutor contextual, 1440 px](screenshots/etapa-05/tutor-1440.png)
- [Tutor contextual, 390 px](screenshots/etapa-05/tutor-390.png)

## Execução

Use o Docker Compose normal para iniciar e migrar o MVP. Importe o catálogo
com o banco pronto. A biblioteca já pode ser usada sem modelos.

```bash
docker compose up -d --wait database
docker compose run --rm --build migrate
python -c "from pathlib import Path; import subprocess; subprocess.run(['docker','compose','run','--rm','-T','migrate','python','-m','app.curriculum_import'], input=Path('data/curriculum/de-a1-a2.json').read_bytes(), check=True)"
docker compose up -d --build --wait
```

Para preparar o runtime, baixe os modelos em um container temporário sem porta
publicada. O volume guarda pesos locais sem acesso a dados de estudantes. Após
a preparação, use o overlay com rede interna e rode a indexação.

```bash
docker run -d --rm --name linguahub-model-download -e OLLAMA_NO_CLOUD=1 -v linguahub-rag-models:/root/.ollama ollama/ollama:0.40.19@sha256:7e8c7ba387b11b09dcce1eff1118b1ab433564ed263434a7730c209f2ee346f4
docker exec linguahub-model-download ollama pull qwen3-embedding:0.6b-q8_0
docker exec linguahub-model-download ollama pull qwen3:4b
docker stop linguahub-model-download
docker compose -f compose.yaml -f compose.rag.yaml up -d --wait ollama backend frontend
docker compose -f compose.yaml -f compose.rag.yaml run --rm migrate python -m app.knowledge_import --embeddings
```

Para Ollama nativo, o backend aceita somente endereço local de operador e
conexão HTTP para `localhost`, loopback, `ollama` ou `host.docker.internal`.
No último caso, configure `RAG_OLLAMA_URL` no ambiente do container, mantenha
`OLLAMA_NO_CLOUD=1` no host e restrinja o endereço de escuta e firewall à rede
autorizada. O overlay testado oferece o caminho local mais simples. [Docker no Ollama](https://docs.ollama.com/docker).

```bash
python scripts/verify_curriculum.py
python scripts/verify_rag.py
python scripts/verify_rag.py --models
python scripts/verify_rag.py --models --evaluate-generation --screenshots docs/evidence/local/etapa-05
```

O primeiro teste usa PostgreSQL descartável. O segundo testa a operação sem
inferência. O terceiro testa o runtime real e a restauração. O quarto também
avalia as 12 perguntas com geração e usa o Chromium e as variáveis Playwright
descritas no README.

## Verificações locais

| Comando ou verificação | Resultado observado |
| --- | --- |
| `python scripts/verify_curriculum.py` | Migração a partir de `0004`, duas importações idempotentes, 25 tópicos, UUIDs históricos preservados e escrita negada ao runtime. |
| `python scripts/verify_rag.py` | Biblioteca e estudo disponíveis sem o Ollama. O tutor retornou 503 de forma explícita. O restore do ensaio sem modelos durou 6,62 s. |
| `python -X utf8 scripts/verify_rag.py --models --evaluate-generation --screenshots docs/evidence/local/etapa-05` | Inferência real, citações recuperadas, isolamento entre duas contas, rejeição de acesso sem autenticação e a registros de terceiro, limites HTTP e descarte de um trecho com instrução inserida. O Chrome confirmou nota e flashcard com HTTP 201. O restore dos 25 trechos e vetores em projeto descartável durou **6,28 s**. |
| `python scripts/smoke.py` | Serviços e proxy saudáveis, persistência e isolamento de rede exercitados. Restore da fixture em 6,53 s. |
| `python scripts/verify_learning.py` | Migrations e reversões em banco descartável, API, RLS e isolamento entre contas exercitados. Restore da fixture de aprendizagem com API em 15,29 s. |
| `python scripts/verify_frontend.py` | 13 grupos passaram em Chrome, com larguras de 320 a 1440 px e sem inferência. |
| Ruff, mypy, pytest e Bandit | Lint, formatação, tipagem e análise estática passaram. Os 17 testes unitários e de contrato incluíram ciclo, duplicata e rejeição de identificador de citação inválido. |
| `npm run lint`, `format:check`, `typecheck` e `build` | Verificações do frontend passaram e o Vite gerou os artefatos de produção. |
| Gitleaks, `pip-audit --strict` e `npm audit --audit-level=moderate` | Gitleaks não detectou segredos no diff. As bases consultadas não retornaram vulnerabilidades conhecidas para as dependências auditadas. |

## Limites e próximos passos

GitHub Actions hospedado, Safari/macOS reais, leitores de tela, revisão
curricular e aprovação acadêmica seguem pendentes. A avaliação de geração
precisa de revisão humana independente, com rubrica para regra, exemplos,
fidelidade, citações e abstenção. O teste de instruções maliciosas cobre um
caso controlado. O filtro textual e as saídas estruturadas não garantem
resistência geral. As consultas ao tutor mantêm uma conexão do banco durante
a inferência. Meça o efeito no pool e na fila antes de ampliar a concorrência.
Recomenda-se concluir a revisão linguística antes de ampliar o corpus,
introduzir agentes ou criar memória adaptativa na Etapa 06.
