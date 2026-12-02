# Roteiro de demonstração acadêmica

**Duração-alvo** — cerca de três minutos com o ambiente preparado. Os tempos
abaixo são uma pauta para apresentação. O ensaio automatizado tem outra duração.

## Preparação

Use a raiz do checkout da [branch de entrega](../README.md#instalação),
Docker em execução e um projeto Compose exclusivo para contas fictícias.
No macOS, use `python3` se esse for o nome do executável. O volume da
demonstração é separado do volume padrão. Em volume vazio, o bootstrap
cria a role de autenticação. Para um volume legado da demonstração que
precise da role, rode `python scripts/provision_auth.py --project linguahub-demo`
após iniciar o banco com `.env` padrão, antes das migrations.

```bash
python scripts/setup_env.py
docker compose -p linguahub-demo config --quiet
docker compose -p linguahub-demo up -d --wait database
docker compose -p linguahub-demo run --rm --build migrate
python -c "from pathlib import Path; import subprocess; subprocess.run(['docker','compose','-p','linguahub-demo','run','--rm','-T','migrate','python','-m','app.curriculum_import'], input=Path('data/curriculum/de-a1-a2.json').read_bytes(), check=True)"
docker compose -p linguahub-demo up -d --build --wait
docker compose -p linguahub-demo ps
```

Para a apresentação com IA, verifique com antecedência o volume de modelos
`linguahub-rag-models`. Se estiver vazio, siga a preparação fixada na
[Etapa 05](evidence/etapa-05.md#execução). Em seguida:

```bash
docker compose -p linguahub-demo -f compose.yaml -f compose.rag.yaml up -d --wait ollama backend frontend
docker compose -p linguahub-demo -f compose.yaml -f compose.rag.yaml run --rm migrate python -m app.knowledge_import --embeddings
python scripts/demo_data.py
```

Para o modo convencional, execute `python scripts/demo_data.py` após iniciar
a stack base. O script prepara duas contas fictícias inscritas em alemão.
Use `linguahub-aluno-a@example.org` e a primeira senha do arquivo local
`.secrets/etapa-02-demo.json`, fora da projeção. Ajuste `--url` se a porta
da API mudou. Abra [a demonstração](http://127.0.0.1:5173/?demonstracao=1).

Crie antes um baralho **Alemão — demonstração** e deixe outro cartão pendente
de revisão para que o plano possa sugerir a fila depois da avaliação ao vivo.
No tutor, aqueça o modelo e confira uma citação para a pergunta sobre
`mit dem Zug`, com o tópico de dativo selecionado. Caso deseje guardar o
resultado real como apoio, deixe a consulta aberta em outra aba já autenticada.
O Bearer fica em memória e uma recarga exige novo login.

### Portas alternativas

Se outra stack já usa 5173 ou 8000, prepare um arquivo separado com portas
livres, por exemplo 5174 e 8001. Execute o bloco uma vez em um projeto
novo. Em novos usos do mesmo volume, reutilize o arquivo já criado para
preservar as credenciais.

```bash
python -c "from pathlib import Path; from scripts.setup_env import create_env; create_env(Path('.env.demo'), frontend_port=5174, backend_port=8001)"
docker compose --env-file .env.demo -p linguahub-demo-alternativo config --quiet
docker compose --env-file .env.demo -p linguahub-demo-alternativo up -d --wait database
docker compose --env-file .env.demo -p linguahub-demo-alternativo run --rm --build migrate
python -c "from pathlib import Path; import subprocess; subprocess.run(['docker','compose','--env-file','.env.demo','-p','linguahub-demo-alternativo','run','--rm','-T','migrate','python','-m','app.curriculum_import'], input=Path('data/curriculum/de-a1-a2.json').read_bytes(), check=True)"
docker compose --env-file .env.demo -p linguahub-demo-alternativo up -d --build --wait
python scripts/demo_data.py --url http://127.0.0.1:8001
```

Abra [a interface alternativa](http://127.0.0.1:5174/?demonstracao=1).
Para ativar IA nesse projeto, use `--env-file .env.demo -p
linguahub-demo-alternativo` nos comandos do overlay e mantenha a URL
alternativa no script de demonstração. Ao parar, use os mesmos parâmetros
do projeto e os mesmos arquivos Compose usados para iniciar a stack.

## Apresentação

| Tempo-alvo | Ação | Evidência a mostrar |
| --- | --- | --- |
| 0:00–0:20 | Mostre React → FastAPI → PostgreSQL/pgvector e Ollama opcional. Faça login e selecione **Alemão**. | A interface usa a API, com sessão privada e currículo consultável. |
| 0:20–0:55 | Em **Caderno e dificuldades → Histórico de erros**, registre `Ich fahre mit den Zug.` e corrija para `Ich fahre mit dem Zug.`. Use a origem **Demonstração**, classificação gramatical e associe **Uso de mit com dativo**. | A dificuldade fica ligada à conta e ao currículo. |
| 0:55–1:35 | Abra **Explicar com IA**. Envie a consulta e abra a fonte recuperada da Grimm Grammar, seção `cas_07`. Enquanto aguarda, explique a diferença entre o contexto pessoal e o corpus compartilhado. | A citação é rastreável. No ensaio final, a geração desta pergunta durou 19,10 s. |
| 1:35–2:20 | Volte à dificuldade e use **Criar flashcard**. Confirme o cartão no baralho preparado. Em **Flashcards → Para revisar**, inicie, revele a resposta e avalie. | O evento de revisão e a próxima data são calculados pelo servidor e persistidos. |
| 2:20–3:00 | Mostre **Progresso** e **Visão geral → Abrir meu plano**. | O histórico reflete erro e revisão. O plano indica uma próxima prática com critérios explícitos, sem medir proficiência. |

Se houver tempo, abra o **Companion** pelo atalho de consulta ou o **Laboratório
de escrita** no tutor. Use apenas o trecho fictício já ensaiado.

## Se o Ollama estiver indisponível

Mostre a mensagem de indisponibilidade uma vez. Abra a biblioteca para consultar
a referência gramatical publicada, registre a correção manualmente e continue
com flashcard, revisão, progresso e plano. Diagnóstico gerado, explicação
contextual e revisão textual por IA dependem do runtime. Caso use a aba já
preparada, identifique a resposta como um resultado real obtido antes da
apresentação. Na execução local final, a revisão de escrita teve geração de
aproximadamente 28 s, por isso fica como demonstração adicional.

Ao encerrar, execute `docker compose -p linguahub-demo down` ou,
com IA, `docker compose -p linguahub-demo -f compose.yaml -f compose.rag.yaml down`.
Os volumes continuam disponíveis.
