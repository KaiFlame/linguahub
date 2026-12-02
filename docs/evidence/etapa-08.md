# Etapa 08 — Laboratório de escrita

Implementação de 02/12/2026 na branch `codex/etapa-08-escrita`, a partir de
`8af1cc2`. O laboratório abre por **Companion → Abrir laboratório de escrita**
ou pelo tutor contextual. [Base da Etapa 07](etapa-07.md).

## Uso e comportamento

Escolha um idioma da conta, cole ou digite até 480 caracteres e solicite
a revisão. A inferência atende ao piloto de alemão. O original permanece
no editor, e o resultado apresenta uma prévia e mudanças categorizadas
como gramática, estilo ou interpretação incerta. Os itens incertos ficam
fora da prévia. Ações manuais de anotação, dificuldade e cartão usam os
formulários existentes.

A operação `POST /api/writing/review` separa a consulta dos
fluxos de gravação. Foi acrescentada porque o contrato do tutor devolvia
uma explicação única, sem pares de substituição e categoria por trecho.
O laboratório compartilha a busca pgvector e a chamada estruturada do tutor.
Até quatro consultas, uma por segmento, são processadas em um único lote
de embeddings. O Qwen3 4B recebe as frases numeradas e até seis referências.
A busca textual complementa candidatos pelos marcadores curriculares `mit` e
`weil` quando o tópico correspondente não aparece na busca vetorial.
A revisão pede até cinco sugestões em uma chamada de geração.
[Corpus e runtime](etapa-05.md).

O servidor confere se o trecho existe uma única vez no original, descarta
alterações sobrepostas ou sem referência recuperada e monta a prévia
aplicando os pares válidos. O vínculo com o tópico vem dos trechos
recuperados. Para uma alteração gramatical com marcador curricular explícito,
a fonte da construção pode ser exibida junto às citações selecionadas pelo
modelo. Quando houver dificuldade preparada a partir de uma sugestão,
o tópico pode ser confirmado no histórico. A mesma associação alimenta a
memória adaptativa. [Diagnóstico e memória](etapa-06.md).

O contexto de estudo é opcional. A API usa a sessão e o idioma para ler
o objetivo, o nível declarado e evidências resumidas dos tópicos recuperados.
O controle de personalização do perfil determina se esse contexto é enviado.
Texto e contexto seguem como dados para o runtime local, sem ferramentas no
modelo. Padrões explícitos de instrução de controle são recusados. Notas,
cartões e dificuldades continuam protegidos pela API, RLS e idempotência.

## Reprodução

Com Docker ativo, os pesos locais preparados pela Etapa 05 e Chromium
configurado conforme o [README](../../README.md#verificações), execute:

```bash
python -X utf8 scripts/verify_writing.py
```

`--offline-only` verifica o caminho manual sem iniciar o Ollama. Os
ensaios criam duas contas fictícias e um banco descartável.

## Verificações

O ensaio inicial corrigiu o dativo e deixou passar a ordem verbal na
segunda frase. A inspeção com dados fictícios mostrou que a busca vetorial
não colocou a seção de `weil` entre os candidatos. A recuperação foi
complementada pelos marcadores do currículo. Com as duas regras disponíveis,
o modelo produziu as duas alterações, mas citou apenas o gênero de `Zug`
para o primeiro caso. A saída agora pode complementar a referência com a
fonte curricular direta recuperada para a construção.

| Verificação | Resultado observado |
| --- | --- |
| Chromium com Ollama local | O editor preservou a redação completa. A revisão sugeriu `mit dem Zug` e `weil ich in Deutschland studieren möchte`, com as seções `cas_07` e `con_04`. Um formulário abriu com a dificuldade e o original como contexto. O cartão criado a partir da correção permaneceu único após reenvio com a mesma chave. |
| Chromium com `--offline-only` | O tutor retornou 503. Anotação e dificuldade foram gravadas após confirmação. A segunda conta abriu o laboratório vazio e recebeu 404 ao consultar registros da primeira. Não houve rolagem horizontal a 320 px. |
| Limites e texto não confiável | O teste confirmou 401 sem sessão, 422 para entrada vazia, tamanho acima de 480 caracteres e comando explícito, e 413 para corpo acima de 8 KiB. |
| Qualidade | ESLint, Prettier, tipagem TypeScript e build Vite passaram. Ruff, mypy, Bandit e 27 testes Python passaram. |

A execução final usou Chromium no Windows com os modelos da Etapa 05. A
recuperação levou **154,3 ms** e a geração **27,25 s** na redação fictícia.
O contexto autorizado estava ativo. As três consultas ao banco confirmaram
um cartão, uma anotação e uma dificuldade na conta autora e zero na outra
conta. O teste simulou a perda da resposta HTTP após a gravação do cartão e
verificou que a repetição recuperou o mesmo identificador.
[Regência do dativo](https://coerll.utexas.edu/gg/gr/cas_07.html) ·
[Orações subordinadas](https://coerll.utexas.edu/gg/gr/con_04.html).

## Limitações

A conferência do vínculo com o texto e da origem das citações não atesta
correção linguística. Consulte as fontes antes de usar as sugestões.
O laboratório utiliza a cobertura real dos 25 tópicos do piloto. A
validação desta etapa cobre uma redação fictícia curta. OCR, fala,
pronúncia e avaliação automática de nível ficam no backlog.
