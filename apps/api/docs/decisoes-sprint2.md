# Decisões da API — Sprint 2: catálogo

O contrato de origem é a seção "Sprint 2 — cadastros" de `docs/api-contract-frontend.md`, do PR #8 (telas do web). Este documento registra o que a API implementa e onde ela fecha pontos que o contrato deixou em aberto. Os caminhos são relativos a `apps/api`.

## Escopo

Entra nesta etapa:

| Recurso | Rota | Leitura | Escrita | `sort` |
| --- | --- | --- | --- | --- |
| Categorias | `/categories` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Setores de produção | `/production-sectors` | `produtos:ler` | `produtos:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Produtos | `/products` | `produtos:ler` | `produtos:gerenciar` | `name`, `code`, `price`, `createdAt` (padrão `name`) |
| Grupos de adicionais | `/product-option-groups` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Importação | `POST /products/import?dryRun=true\|false` | — | `produtos:gerenciar` | — |

Cada recurso, menos a importação, tem `GET` (lista), `POST`, `GET /:id`, `PATCH /:id` e `PATCH /:id/status`.

Ficam para as próximas etapas:

- Áreas, mesas, clientes, fornecedores e formas de pagamento, com as 8 permissões novas.

## Permissões

- O decorator `@Permissoes(...)` (`src/common/tenant/permissoes.decorator.ts`) exige permissões do catálogo de `src/modules/papeis/permissoes.ts`, conforme o papel na empresa ativa. O `RolesGuard` verifica `@Papeis` e `@Permissoes`.
- Com a matriz atual, todos os papéis leem o catálogo. Só Admin e Gerente escrevem. A sugestão do front para Caixa, Garçom e Cozinha (só leitura) fica confirmada.

## Listagem

- Query comum em `src/common/listagem/listagem.ts`: `page`, `pageSize` (máximo 100), `search`, `active`, `sort` e `order`.
- `active` aceita `true`, `false` ou `all`. Sem o parâmetro, só ativos. Outro valor: 400.
- `sort` fora da lista do recurso: 400, com `errors: [{field: "sort", message: "Ordenação inválida. Use: ..."}]`.
- O `id` entra como critério de desempate em toda ordenação, para a paginação não repetir nem pular registros com o mesmo valor.
- A busca não diferencia maiúsculas. Em produtos, ela olha nome e código.

## Regras

- **Unicidade.** O nome de categoria, de setor e de produto e o código de produto são únicos na empresa, sem diferenciar maiúsculas: 409 com a mensagem do campo, por exemplo "Já existe um produto com este código.". O banco tem índice único no valor exato (`empresa_id` + `nome`, `empresa_id` + `codigo`). A comparação sem maiúsculas é feita no serviço.
- **Nome de produto único.** O contrato só exige código único. O nome único já existia no schema (`produtos_empresa_id_nome_key`) e foi mantido. Se a pizzaria precisar de dois itens com o mesmo nome em categorias diferentes, é preciso remover esse índice.
- **Referências.** `categoryId` e `productionSectorId` precisam ser da empresa e estar ativos. Senão: 400 com erro no campo ("Categoria não encontrada." ou "Esta categoria está inativa."). Id de outra empresa responde como não encontrado, sem revelar que existe.
- **Categoria ou setor desativados depois.** O produto continua neles e pode ser editado sem trocar de categoria. A checagem de ativo só vale quando o PATCH muda a referência.
- **PATCH.** Campo ausente não muda. `null` (ou texto vazio) apaga os opcionais: descrição, código, setor, impressora, NCM e CFOP. `null` em campo obrigatório (nome, categoria, unidade, preço, ordem) responde 400 "Este campo não pode ficar vazio.".
- **`active`.** Não entra no POST nem no PATCH do recurso: enviar `active` ali responde 400 "Campo não permitido.". Só o `/status` muda a situação. O registro nasce ativo.
- **Preço.** Texto decimal com ponto e até duas casas (`^\d{1,8}(\.\d{1,2})?$`), gravado em `Decimal(10, 2)`. A resposta sempre traz duas casas: `"49.9"` vira `"49.90"`. Vírgula como decimal responde 400. A conversão de `39,90` fica com o front ou com o importador CSV.
- **NCM e CFOP.** Opcionais. Preenchidos, o NCM tem 8 dígitos e o CFOP 4. A obrigatoriedade continua em decisão com o Edson (`apps/web/src/lib/product-rules.ts` no PR #8).
- **Unidade.** Enum `UnidadeProduto`: `UN`, `KG`, `G`, `L`, `ML`, `PORCAO`.

## Grupos de adicionais

- **Forma.** Grupo: `productId`, `name`, `minSelect`, `maxSelect`, `sortOrder`, `active`, `options[]`. Item: `id`, `name`, `price`, `sortOrder`, `active`. O preço do item soma ao do produto e segue a mesma regra de preço do produto.
- **Listagem.** `GET /product-option-groups` aceita `productId`, busca pelo nome do grupo e traz os itens de cada grupo, ativos e inativos, por `sortOrder` e nome.
- **Detalhe do produto.** `GET /products/:id` traz `optionGroups` com todos os grupos do produto, ativos e inativos, na ordem do cardápio. O formulário do produto edita os inativos também.
- **Seleção.** `0 ≤ minSelect ≤ maxSelect ≤ 100`, `maxSelect` pelo menos 1 e `minSelect` sem passar do número de itens ativos. Senão o grupo seria impossível de atender no pedido. `minSelect` ausente vale 0.
- **Itens.** De 1 a 100 por grupo. Nome de item repetido no mesmo grupo, sem diferenciar maiúsculas: 400 em `options.N.name`. A checagem é no serviço, sem índice único, para que o PATCH possa trocar o nome de dois itens entre si.
- **Nome do grupo.** Único no produto, sem diferenciar maiúsculas: 409 "Este produto já tem um grupo com este nome.". O contrato não pedia; dois grupos "Borda" no mesmo produto não fazem sentido no pedido.
- **`active` no corpo.** Exceção à regra geral: o POST e o PATCH do grupo aceitam `active` (do grupo e dos itens), porque o formulário do produto grava o grupo inteiro de uma vez. O `/status` também funciona.
- **PATCH e `options`.** Quando vem, substitui a lista: item com `id` é mantido e alterado, sem `id` é criado, o que ficou de fora é apagado. Tudo numa transação. `id` que não é deste grupo: 400 em `options.N.id`. Sem pedido apontando para item de adicional, apagar não perde histórico. Quando o pedido passar a guardar o item escolhido, a remoção vira desativação.
- **Produto.** O `productId` precisa ser da empresa (senão 400 "Produto não encontrado."). Produto inativo também aceita grupo. O PATCH aceita `productId` porque o formulário o reenvia, mas o grupo não muda de produto: outro valor responde 400.

## Importação de produtos (CSV)

- **Leitura igual à do web.** `src/modules/catalogo/importacao/csv.ts` segue `apps/web/src/lib/csv.ts` e o `parseMoney` do PR #8: separador detectado no cabeçalho, campos entre aspas (com separador, aspas dobradas e quebra de linha), linhas vazias ignoradas, colunas em qualquer ordem e sem diferenciar maiúsculas. `line` é a linha do arquivo, então um campo com quebra de linha conta as duas.
- **Preço.** O último sinal (vírgula ou ponto) é o decimal, com 1 ou 2 casas. O outro só separa milhar. Aceita `R# Decisões da API — Sprint 2: catálogo

O contrato de origem é a seção "Sprint 2 — cadastros" de `docs/api-contract-frontend.md`, do PR #8 (telas do web). Este documento registra o que a API implementa e onde ela fecha pontos que o contrato deixou em aberto. Os caminhos são relativos a `apps/api`.

## Escopo

Entra nesta etapa:

| Recurso | Rota | Leitura | Escrita | `sort` |
| --- | --- | --- | --- | --- |
| Categorias | `/categories` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Setores de produção | `/production-sectors` | `produtos:ler` | `produtos:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Produtos | `/products` | `produtos:ler` | `produtos:gerenciar` | `name`, `code`, `price`, `createdAt` (padrão `name`) |
| Grupos de adicionais | `/product-option-groups` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Importação | `POST /products/import?dryRun=true\|false` | — | `produtos:gerenciar` | — |

Cada recurso, menos a importação, tem `GET` (lista), `POST`, `GET /:id`, `PATCH /:id` e `PATCH /:id/status`.

Ficam para as próximas etapas:

- Áreas, mesas, clientes, fornecedores e formas de pagamento, com as 8 permissões novas.

## Permissões

- O decorator `@Permissoes(...)` (`src/common/tenant/permissoes.decorator.ts`) exige permissões do catálogo de `src/modules/papeis/permissoes.ts`, conforme o papel na empresa ativa. O `RolesGuard` verifica `@Papeis` e `@Permissoes`.
- Com a matriz atual, todos os papéis leem o catálogo. Só Admin e Gerente escrevem. A sugestão do front para Caixa, Garçom e Cozinha (só leitura) fica confirmada.

## Listagem

- Query comum em `src/common/listagem/listagem.ts`: `page`, `pageSize` (máximo 100), `search`, `active`, `sort` e `order`.
- `active` aceita `true`, `false` ou `all`. Sem o parâmetro, só ativos. Outro valor: 400.
- `sort` fora da lista do recurso: 400, com `errors: [{field: "sort", message: "Ordenação inválida. Use: ..."}]`.
- O `id` entra como critério de desempate em toda ordenação, para a paginação não repetir nem pular registros com o mesmo valor.
- A busca não diferencia maiúsculas. Em produtos, ela olha nome e código.

## Regras

- **Unicidade.** O nome de categoria, de setor e de produto e o código de produto são únicos na empresa, sem diferenciar maiúsculas: 409 com a mensagem do campo, por exemplo "Já existe um produto com este código.". O banco tem índice único no valor exato (`empresa_id` + `nome`, `empresa_id` + `codigo`). A comparação sem maiúsculas é feita no serviço.
- **Nome de produto único.** O contrato só exige código único. O nome único já existia no schema (`produtos_empresa_id_nome_key`) e foi mantido. Se a pizzaria precisar de dois itens com o mesmo nome em categorias diferentes, é preciso remover esse índice.
- **Referências.** `categoryId` e `productionSectorId` precisam ser da empresa e estar ativos. Senão: 400 com erro no campo ("Categoria não encontrada." ou "Esta categoria está inativa."). Id de outra empresa responde como não encontrado, sem revelar que existe.
- **Categoria ou setor desativados depois.** O produto continua neles e pode ser editado sem trocar de categoria. A checagem de ativo só vale quando o PATCH muda a referência.
- **PATCH.** Campo ausente não muda. `null` (ou texto vazio) apaga os opcionais: descrição, código, setor, impressora, NCM e CFOP. `null` em campo obrigatório (nome, categoria, unidade, preço, ordem) responde 400 "Este campo não pode ficar vazio.".
- **`active`.** Não entra no POST nem no PATCH do recurso: enviar `active` ali responde 400 "Campo não permitido.". Só o `/status` muda a situação. O registro nasce ativo.
- **Preço.** Texto decimal com ponto e até duas casas (`^\d{1,8}(\.\d{1,2})?$`), gravado em `Decimal(10, 2)`. A resposta sempre traz duas casas: `"49.9"` vira `"49.90"`. Vírgula como decimal responde 400. A conversão de `39,90` fica com o front ou com o importador CSV.
- **NCM e CFOP.** Opcionais. Preenchidos, o NCM tem 8 dígitos e o CFOP 4. A obrigatoriedade continua em decisão com o Edson (`apps/web/src/lib/product-rules.ts` no PR #8).
- **Unidade.** Enum `UnidadeProduto`: `UN`, `KG`, `G`, `L`, `ML`, `PORCAO`.

## Grupos de adicionais

- **Forma.** Grupo: `productId`, `name`, `minSelect`, `maxSelect`, `sortOrder`, `active`, `options[]`. Item: `id`, `name`, `price`, `sortOrder`, `active`. O preço do item soma ao do produto e segue a mesma regra de preço do produto.
- **Listagem.** `GET /product-option-groups` aceita `productId`, busca pelo nome do grupo e traz os itens de cada grupo, ativos e inativos, por `sortOrder` e nome.
- **Detalhe do produto.** `GET /products/:id` traz `optionGroups` com todos os grupos do produto, ativos e inativos, na ordem do cardápio. O formulário do produto edita os inativos também.
- **Seleção.** `0 ≤ minSelect ≤ maxSelect ≤ 100`, `maxSelect` pelo menos 1 e `minSelect` sem passar do número de itens ativos. Senão o grupo seria impossível de atender no pedido. `minSelect` ausente vale 0.
- **Itens.** De 1 a 100 por grupo. Nome de item repetido no mesmo grupo, sem diferenciar maiúsculas: 400 em `options.N.name`. A checagem é no serviço, sem índice único, para que o PATCH possa trocar o nome de dois itens entre si.
- **Nome do grupo.** Único no produto, sem diferenciar maiúsculas: 409 "Este produto já tem um grupo com este nome.". O contrato não pedia; dois grupos "Borda" no mesmo produto não fazem sentido no pedido.
- **`active` no corpo.** Exceção à regra geral: o POST e o PATCH do grupo aceitam `active` (do grupo e dos itens), porque o formulário do produto grava o grupo inteiro de uma vez. O `/status` também funciona.
- **PATCH e `options`.** Quando vem, substitui a lista: item com `id` é mantido e alterado, sem `id` é criado, o que ficou de fora é apagado. Tudo numa transação. `id` que não é deste grupo: 400 em `options.N.id`. Sem pedido apontando para item de adicional, apagar não perde histórico. Quando o pedido passar a guardar o item escolhido, a remoção vira desativação.
- **Produto.** O `productId` precisa ser da empresa (senão 400 "Produto não encontrado."). Produto inativo também aceita grupo. O PATCH aceita `productId` porque o formulário o reenvia, mas o grupo não muda de produto: outro valor responde 400.

. `1.234` é inválido, porque teria 3 casas.
- **Unidade.** Sem diferenciar maiúsculas nem acento (`Porção` vale `PORCAO`). **NCM e CFOP** aceitam pontuação (`2106.90.90`). **`ativo`** aceita também `s`/`n`, `ativo`/`inativo`.
- **UTF-8 estrito.** Arquivo salvo em ANSI (Excel antigo) responde 400 "Salve o arquivo em UTF-8.". Sem essa checagem, os acentos virariam "�" nos nomes gravados.
- **400 sem gravar nada.** Para `dryRun` ausente ou inválido (campo `dryRun`), corpo sem o arquivo no campo `file`, arquivo acima de 2 MB, cabeçalho vazio, coluna faltando, desconhecida ou repetida, e mais de 5.000 linhas de dados. A resposta traz `message` e `errors: [{field: "file", message}]`.
- **Nome único.** O contrato não trata, mas o banco tem nome de produto único na empresa. A prévia aponta "Já existe um produto com este nome." contra o banco e contra as linhas anteriores do arquivo. Quem é renomeado por código libera o nome antigo para as linhas seguintes. Produto cadastrado sem código não pode ser atualizado pelo CSV: a linha sem código tenta criar e bate no nome.
- **Categoria e setor.** Comparados pelo nome, sem diferenciar maiúsculas. Inativos seguem a regra do PATCH: o produto que já está neles continua, mas outro não entra.
- **Atualização.** Muda nome, código (com a grafia do arquivo), categoria, setor, unidade, preço, NCM, CFOP e situação. Setor, NCM ou CFOP vazios apagam o valor. A descrição nunca muda.
- **Gravação.** `dryRun=false` grava as linhas válidas numa única transação. Se algo falhar no meio, por exemplo outra pessoa criando um produto com o mesmo nome ao mesmo tempo, nada fica gravado: 409 e a importação pode ser repetida.
- **Upload.** `@fastify/multipart` registrado em `app.setup.ts`, com um arquivo de até 2 MB. O limite padrão de 1 MB do corpo no Fastify não vale para multipart, e o e2e confirma que um arquivo de 1,5 MB passa.

## Banco

Migration `20261214150000_catalogo`:

- Cria `setores_producao`, com `impressora` opcional e nome único por empresa.
- Em `produtos`: acrescenta `codigo`, `unidade` (padrão `UN`), `ncm`, `cfop` e `setor_producao_id` (FK com `ON DELETE SET NULL`), e torna `categoria_id` obrigatório.
- Um banco com produto sem categoria precisa ter isso corrigido antes de aplicar a migration. O seed sempre preenche a categoria.

O seed passa a criar os setores Forno e Bar (Pizzaria) e Chapa e Bar (Lanchonete), e associa cada produto ao seu setor.

Migration `20261214180000_grupos_adicionais`: cria `grupos_adicionais` (nome único por produto) e `opcoes_adicionais`. As duas guardam `empresa_id`, para filtrar por empresa sem passar pelo produto. Apagar o produto apaga os grupos e os itens. A migration só cria tabelas.

O seed cria o grupo Borda (opcional, até 1: Catupiry e Cheddar, R$ 8,00 cada) em cada pizza.
