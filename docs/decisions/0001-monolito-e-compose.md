# ADR 0001 — Monólito modular e ambiente local portável

**Status:** adotado para desenvolvimento em 30/11/2026.

O projeto começa com React e Vite no navegador, FastAPI como backend
modular e um PostgreSQL com pgvector. Docker Compose oferece o mesmo fluxo
de execução em hosts diferentes. Os manifestos das imagens são fixados por
digest e disponibilizam AMD64 e ARM64. Os lockfiles fixam as dependências da
aplicação. A inicialização normal exige CPU e memória usuais para o ambiente
web e o banco.

Um único banco mantém transações e integridade relacional e disponibiliza
busca vetorial quando houver dados e consultas que a justifiquem. Os módulos
de domínio serão organizados dentro do backend quando surgirem contratos
concretos. O serviço de inferência poderá ser separado por requisitos de
aceleração e isolamento. A hospedagem definitiva depende de confirmação.

Os digests precisam ser revisados em atualizações de segurança. Compose
Watch copia os fontes e reduz a dependência de bind mounts de desenvolvimento.
O bootstrap SQL é montado como arquivo somente leitura.
