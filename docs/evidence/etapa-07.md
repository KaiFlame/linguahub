# Etapa 07 — LinguaHub Companion

Implementação de 02/12/2026 na branch `codex/etapa-07-companion`, a partir
de `ebaa4d3`. O popup autenticado substitui temporariamente a extensão Chrome.
[Base validada da Etapa 06](etapa-06.md).

## Uso

1. Entre no espaço de estudos e abra **Companion** na navegação. Em tela
   estreita, procure **Consulta**.
2. Cole ou digite um trecho. O seletor começa no idioma ativo e mostra os
   idiomas da conta. Expanda **Contexto e origem** para registrar a procedência.
3. Escolha **Explicar com o tutor** para consultar o RAG local. Confira os
   trechos e os links de referência apresentados com a resposta.
4. Prepare uma anotação, um flashcard ou uma dificuldade. Revise o conteúdo
   no formulário e confirme o registro. Ao salvar uma dificuldade, o
   aplicativo abre o detalhe no histórico para consultar o diagnóstico e
   confirmar separadamente a classificação e a associação ao tópico.

As ações manuais ficam disponíveis após uma falha de inferência. O
Companion reaproveita `/api/tutor`, `/api/notes`, `/api/flashcards`,
`/api/errors` e o diagnóstico adaptativo. A interpretação do tutor e a
classificação sugerida permanecem assistivas. O currículo piloto e a
configuração de Ollama são os da Etapa 05. [Preparação do RAG](etapa-05.md).

## Privacidade e escopo

O rascunho fica em memória no popup. O texto, o contexto e a origem entram
no pedido de explicação somente após ação do estudante. A sessão continua
com Bearer em memória. As consultas e escritas usam os mesmos controles de
proprietário e RLS. Os formulários conservam a chave de idempotência ao
reenviar a mesma criação.

O link **Abrir Google Tradutor em outra aba** abre a página inicial externa,
com `noopener noreferrer` e sem adicionar dados à URL. A colagem no
destino é manual. A entrega é o popup interno. [Google Tradutor](https://translate.google.com/).

## Reprodução

Configure Chromium e o módulo Playwright conforme o
[README](../../README.md#verificações). Execute com Docker ativo e os
modelos locais já preparados:

```bash
python -X utf8 scripts/verify_companion.py
```

A opção `--offline-only` executa o cenário convencional sem carregar o
Ollama. O teste cria duas contas fictícias em um projeto descartável.

## Resultados observados

| Verificação | Resultado |
| --- | --- |
| Chromium com Ollama local | O teste colou `Ich fahre mit dem Zug.`, solicitou a explicação e conferiu o link para a seção `cas_07` de Grimm Grammar. O formulário gravou o flashcard. Após simular a perda da primeira resposta, o reenvio usou a mesma chave e recebeu o mesmo identificador. |
| Chromium com `--offline-only` | O tutor retornou 503. Foi possível gravar anotação e dificuldade, solicitar sugestão determinística, confirmar a classificação e associar o tópico. A interface funcionou a 320 px sem rolagem horizontal. |
| Troca de conta e API | O novo popup abriu vazio após a troca de conta. A segunda conta não listou os registros da primeira e recebeu 404 ao consultar a anotação e a dificuldade por identificador. |
| Link externo | O navegador abriu o endereço inicial em outra aba. O teste interceptou a navegação e confirmou URL sem parâmetros, cabeçalhos sem autorização ou referenciador e `window.opener` nulo. |
| Código | ESLint, Prettier, TypeScript e build Vite passaram. O script Python passou em Ruff e mypy. |

A primeira execução confirmou a jornada com inferência e parou no seletor
de classificação do teste. Após corrigir o seletor, executei apenas o
cenário afetado com `--offline-only`. A suíte de regressão anterior fica
disponível para a auditoria final. As explicações dependem da cobertura
curricular e da disponibilidade do runtime local.
