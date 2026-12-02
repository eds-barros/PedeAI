# Contrato de API esperado pelo frontend

Fonte: decisões do backend da Sprint 1 (revisões 1.1 e 1.2). Cliente em `apps/web/src/lib/api`. Mock em `apps/web/src/mocks`.

A API fica em `apps/api`. O app web fica em `apps/web`. O `pnpm-workspace.yaml` só lista `apps/*`, então o pacote da API entra sem uma entrada extra.

## Base

- Prefixo `/api/v1`. `NEXT_PUBLIC_API_URL` já inclui esse prefixo, sem barra no final.
- Swagger: `/api/docs` na origem do servidor.
- CORS via `CORS_ORIGIN` (exemplo `http://localhost:3000`). Auth no header `Authorization: Bearer`. Sem cookie de sessão na API.
- Erros: `{statusCode, message, errors?: [{field, message}]}`. `message` em pt-BR. `errors` em validação (400) vai para os campos. Sem `errors`, a UI mostra `message` (é o caso do 403 e do 409).
- Papéis: `ADMIN`, `GERENTE`, `CAIXA`, `GARCOM`, `COZINHA`. O papel é do vínculo com a empresa ativa.
- IDs: UUID v4. O mock de demonstração ainda usa ids legíveis (`usr_ana`, `cmp_praca`) para as contas fixas; usuários criados na tela recebem UUID.
- Access token: 15 min, só em memória. Refresh: 7 dias, opaco, em `sessionStorage`, rotação a cada uso, uma renovação em voo. Reúso do refresh revoga a sessão. 401 de sessão: `Sessão inválida ou expirada.` Cookie `pedeai_session` guarda `userId`, `companyId`, `role` e `permissions` só para o proxy do Next. Não autoriza a API.
- Empresa ativa vem do token (`empresaId` / sessão). Troca só por `POST /auth/switch-company`. O access anterior passa a receber 401.
- Login inválido, usuário sem vínculo ativo ou desativado: 401 `E-mail ou senha inválidos.`
- Outra empresa: 404. Sem permissão: 403. Sem token, expirado, revogado ou vínculo inativo: 401. Último admin: 409. Rate limit: 429 com `Retry-After`.

## Permissões

`GET /me` devolve `permissions: string[]`. O menu e as ações usam essa lista. Se ela não vier, o frontend cai na matriz de `src/lib/permissions.ts`.

| Papel | Permissions |
| --- | --- |
| ADMIN | todas |
| GERENTE | todas, exceto `empresa:editar` e `usuarios:gerenciar` |
| CAIXA | `empresa:ler`, `produtos:ler`, `pedidos:ler`, `pedidos:gerenciar`, `pdv:operar`, `caixa:operar` |
| GARCOM | `empresa:ler`, `produtos:ler`, `pedidos:ler`, `pedidos:gerenciar` |
| COZINHA | `empresa:ler`, `produtos:ler`, `pedidos:ler`, `cozinha:operar` |

Catálogo: `empresa:ler`, `empresa:editar`, `usuarios:ler`, `usuarios:gerenciar`, `papeis:ler`, `produtos:ler`, `produtos:gerenciar`, `pedidos:ler`, `pedidos:gerenciar`, `pdv:operar`, `caixa:operar`, `cozinha:operar`, `relatorios:ler`.

Nesta sprint o menu esconde produtos, pedidos, pdv, caixa, cozinha e relatórios (`UNRELEASED_MODULES_VISIBLE = false`). Usuários aparece para quem tem `usuarios:ler`. Criar, editar e ativar/desativar exigem `usuarios:gerenciar` (só Admin).

## Auth

### `POST /auth/login`

`{email, password}` → 200 `{accessToken, refreshToken, user:{id,name,email}, companies:[{id,name,role}], activeCompanyId}`.

Empresa ativa: `ultimaEmpresaId` se o vínculo estiver ativo; senão o primeiro vínculo ativo em ordem alfabética do nome. Várias empresas: o frontend ainda abre a tela de escolha.

401 `E-mail ou senha inválidos.` 429 depois de 5 falhas em 15 min para o par IP+e-mail (bloqueio de 15 min) ou 20 req/15 min por IP. O mock cobre o par IP+e-mail.

### `POST /auth/refresh`

`{refreshToken}` → 200 `{accessToken, refreshToken}`. 401 se inválido, expirado, revogado ou reusado.

### `POST /auth/logout`

Bearer + `{refreshToken}` → 204.

### `POST /auth/forgot-password`

`{email}` → 204 sempre, inclusive conta inexistente ou sem vínculo ativo. O mock responde 429 depois de 5 pedidos por hora no mesmo IP.

### `POST /auth/reset-password`

`{token, newPassword}` → 204. Token ruim, expirado (1 h, uso único) ou de usuário sem acesso: 400 `Token inválido ou expirado.` Revoga os refresh do usuário. Senha: 8 a 72 caracteres, com letra e número.

No mock, o token fixo `demo-reset` redefine a senha de `admin.pizzaria@pedeai.local`. Na API real o link sai no log do processo (não há endpoint HTTP de teste).

### `PATCH /auth/change-password`

Bearer `{currentPassword, newPassword}` → 204. Senha atual errada: 400 com `errors` em `currentPassword`. Mesma política de senha. Revoga os outros refresh; a sessão atual continua.

### `POST /auth/switch-company`

Bearer `{companyId}` → 200 `{accessToken, refreshToken, activeCompanyId, role}`. Sem vínculo ativo: 404 `Empresa não encontrada.` O frontend em seguida chama `GET /me` para pegar as permissions do novo papel.

## Sessão e empresa

### `GET /me`

`{user, companies, activeCompanyId, role, permissions}`. `companies` só traz vínculos ativos.

### `GET /companies/current`

Todo papel: `{id, nomeFantasia, slug, logoUrl}`. ADMIN e GERENTE também recebem `razaoSocial`, `cnpj`, `telefone`, `email`, `endereco`.

### `PATCH /companies/current`

ADMIN (`empresa:editar`). Corpo: `nomeFantasia`, `razaoSocial`, `telefone`, `email`, `endereco`, `logoUrl`. `cnpj` e `slug` não mudam.

### `GET /roles`

ADMIN e GERENTE (`papeis:ler`).

A resposta é um array, não um objeto `{ data }`:

```json
[{ "role": "ADMIN", "label": "Administrador", "permissions": ["empresa:ler", "usuarios:gerenciar"] }]
```

O formulário de usuário usa essa lista e, se a chamada falhar, os cinco papéis locais.

## Usuários

Resposta de usuário: `{id, name, email, role, active, createdAt, updatedAt}`.

### `GET /users`

`usuarios:ler` (Admin e Gerente). Query `page`, `pageSize` (máx. 100), `search`, `role`, `active`. Sem `active`, lista todos, inclusive desativados.

`{data, meta:{page, pageSize, total, totalPages}}`. Com `total` 0, `totalPages` é 0.

### `POST /users`

`usuarios:gerenciar` (só Admin). `{name, email, password, role}` → 201.

409 `Não foi possível cadastrar este e-mail.` se o e-mail já existe em qualquer empresa, inclusive vínculo desativado. Não cria vínculo com usuário existente e não devolve o id.

### `GET /users/:id`

`usuarios:ler`. 200 mesmo desativado (`active: false`). 404 se não pertence à empresa ativa.

### `PATCH /users/:id`

`usuarios:gerenciar`. `{name?, role?}` → 200. E-mail não entra neste corpo.

403 `Você não pode alterar o próprio papel ou status.` se o papel mudaria. 409 `A empresa precisa ter ao menos um administrador ativo.` ao rebaixar ou desativar o último admin.

### `PATCH /users/:id/status`

`usuarios:gerenciar`. `{active}` → 200. Desativar a si mesmo: 403 com a mesma frase. Desativar o último admin: 409 com a frase do último admin.

## O que o mock não reproduz por completo

- bcrypt custo 12 e o tempo igual do 409 (o mock não hasheia).
- 20 requisições de login por IP, além do par IP+e-mail.
- Envio real de e-mail. O token de reset de demonstração é fixo.
- Claim JWT `sid` assinada. O mock guarda a sessão em memória e recusa o access antigo depois do `switch-company`.

## Sprint 2 — cadastros

**Acordado e ainda não implementado no backend.** Nada disso existe em `apps/api`. O PR do backend vem depois. O mock em `apps/web/src/mocks/catalog-handlers.ts` responde estes contratos para o modo demonstração.

Como ligar a seção no menu:

- `NEXT_PUBLIC_API_MOCK=true` mostra os cadastros e usa o MSW.
- Sem o mock, a seção fica escondida. `NEXT_PUBLIC_CADASTROS_VISIBLE=true` libera a seção contra a API real.
- O item só aparece se `GET /me` trouxer a permissão de leitura. Enquanto o backend não emitir as permissões novas, a flag sozinha não basta, exceto para o que já existe hoje (`produtos:ler` e `produtos:gerenciar`).

### Permissões

O `GET /me` passa a devolver 21 permissões. As 13 da Sprint 1 continuam. Entram 8 novas: `mesas:ler`, `mesas:gerenciar`, `clientes:ler`, `clientes:gerenciar`, `fornecedores:ler`, `fornecedores:gerenciar`, `pagamentos:ler`, `pagamentos:gerenciar`.

Não há um par por tela. O catálogo inteiro — categorias, setores de produção, grupos de adicionais, produtos e o CSV — usa `produtos:ler` e `produtos:gerenciar`. Áreas e mesas usam `mesas:ler` e `mesas:gerenciar`.

Quem escreve é Admin e Gerente. A exceção é cliente: Caixa também cria e edita (`clientes:gerenciar`). Fornecedores só aparecem para Admin e Gerente. Não há `DELETE`: desativar é só `PATCH /:id/status` com `{active}`.

A leitura de Caixa, Garçom e Cozinha abaixo é sugestão do front, para o backend confirmar. Quem tem `produtos:ler` vê categorias, produtos e setores, porque esses recursos compartilham a mesma permissão.

| Tela | Leitura | Escrita | Admin | Gerente | Caixa | Garçom | Cozinha |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Categorias, produtos, adicionais, setores e CSV | `produtos:ler` | `produtos:gerenciar` | ler e gerenciar | ler e gerenciar | ler | ler | ler |
| Áreas e mesas | `mesas:ler` | `mesas:gerenciar` | ler e gerenciar | ler e gerenciar | ler | ler | — |
| Clientes | `clientes:ler` | `clientes:gerenciar` | ler e gerenciar | ler e gerenciar | ler e gerenciar | ler | — |
| Fornecedores | `fornecedores:ler` | `fornecedores:gerenciar` | ler e gerenciar | ler e gerenciar | — | — | — |
| Formas de pagamento | `pagamentos:ler` | `pagamentos:gerenciar` | ler e gerenciar | ler e gerenciar | ler | — | — |

### Rotas

Prefixo `/api/v1`. Toda listagem: `GET /recurso?page&pageSize&search&active&sort&order`. `order` é `asc` ou `desc`. Resposta `{data, meta:{page, pageSize, total, totalPages}}`. Com `total` 0, `totalPages` é 0. `pageSize` máximo 100. `sort` fora da lista do recurso: 400.

`active` aceita `true`, `false` ou `all`. Sem o parâmetro, ou com `true`, a lista traz só os ativos. `false` traz só os inativos. `all` traz os dois. A tela abre em Ativos e oferece Inativos e Todos.

Também `POST`, `GET /:id`, `PATCH /:id` e `PATCH /:id/status` com `{active: boolean}`. POST devolve 201. O registro nasce ativo. Não há `DELETE` nesta sprint. `active` não entra no POST nem no PATCH do recurso: só o `/status` muda a situação.

Erros: `{statusCode, message, errors?: [{field, message}]}`. 400 validação, 403 sem permissão, 404 de outra empresa, 409 nome ou código duplicado.

| Recurso | Rota | Leitura | Escrita | `sort` |
| --- | --- | --- | --- | --- |
| Categorias | `/categories` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Produtos | `/products` | `produtos:ler` | `produtos:gerenciar` | `name`, `code`, `price`, `createdAt` (padrão `name`) |
| Grupos de adicionais | `/product-option-groups` | `produtos:ler` | `produtos:gerenciar` | `name`, `sortOrder`, `createdAt` (padrão `sortOrder`) |
| Áreas | `/areas` | `mesas:ler` | `mesas:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Mesas | `/tables` | `mesas:ler` | `mesas:gerenciar` | `name`, `seats`, `createdAt` (padrão `name`) |
| Clientes | `/customers` | `clientes:ler` | `clientes:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Fornecedores | `/suppliers` | `fornecedores:ler` | `fornecedores:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Formas de pagamento | `/payment-methods` | `pagamentos:ler` | `pagamentos:gerenciar` | `name`, `type`, `createdAt` (padrão `name`) |
| Setores de produção | `/production-sectors` | `produtos:ler` | `produtos:gerenciar` | `name`, `createdAt` (padrão `name`) |
| Importação | `POST /products/import?dryRun=true\|false` | — | `produtos:gerenciar` | — |

`GET /product-option-groups` aceita `productId`. A busca de mesas olha o nome da mesa e o nome da área. A busca de produtos olha nome e código. A busca de clientes e fornecedores olha nome, documento, telefone e e-mail.

### Campos

Todos levam `id`, `createdAt` e `updatedAt`. Preço é string decimal com duas casas, como `"39.90"`. Sem float.

- **Category:** `name`, `sortOrder`, `active`. Nome único na empresa.
- **Product:** `name`, `description?`, `code?` (único na empresa, comparação sem diferenciar maiúsculas), `categoryId`, `productionSectorId?`, `unit` (`UN`, `KG`, `G`, `L`, `ML`, `PORCAO`), `price`, `ncm?` (8 dígitos quando preenchido), `cfop?` (4 dígitos quando preenchido), `active`. A listagem inclui `category: {id, name}` e `productionSector: {id, name} | null`. `GET /products/:id` inclui também `optionGroups`.

NCM, CFOP e o código seguem opcionais. Se vierem preenchidos, NCM tem 8 dígitos e CFOP tem 4. A obrigatoriedade de NCM e CFOP, a do código/SKU, as regras dos adicionais e as do CSV ainda estão em decisão com o Edson. O interruptor único é `apps/web/src/lib/product-rules.ts`: schemas, parser e mock leem de lá.
- **ProductOptionGroup:** `productId`, `name`, `minSelect`, `maxSelect`, `sortOrder`, `active`, `options[]`. Cada option: `id`, `name`, `price`, `sortOrder`, `active`. Vale `0 ≤ minSelect ≤ maxSelect` e ao menos uma option. O PATCH substitui `options` quando o campo vem no corpo. O grupo é gravado em `/product-option-groups`, não dentro do PATCH do produto.
- **ProductionSector:** `name`, `printerName?`, `active`.
- **Area:** `name`, `active`.
- **Table:** `areaId`, `name`, `seats?`, `active`, e `area: {id, name}` na resposta. Nome único dentro da área.
- **Customer:** `name`, `phone?`, `email?`, `document?` (CPF ou CNPJ), `address?`, `active`.
- **Supplier:** `name`, `document?`, `phone?`, `email?`, `active`.
- **PaymentMethod:** `name`, `type` (`DINHEIRO`, `PIX`, `CREDITO`, `DEBITO`, `VALE`, `OUTRO`), `active`.

Telefone e documento podem chegar mascarados. O mock guarda só os dígitos. Documento duplicado na empresa: 409.

### Importação de produtos

`POST /products/import?dryRun=true|false`, `multipart/form-data`, campo `file`. Até 2 MB e 5.000 linhas de dados. `dryRun` ausente ou diferente de `true`/`false`: 400.

CSV UTF-8, com ou sem BOM. Separador `;` ou `,` (o que predominar no cabeçalho). Decimal com vírgula ou ponto. Colunas, nesta grafia: `nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo`.

`categoria` e `setor` são o nome já cadastrado. Setor vazio deixa o produto sem setor. `ativo` vazio vale sim. Aceita `sim`/`não`, `true`/`false`, `1`/`0`. Código existente atualiza; código novo cria. Código vazio sempre cria. Duas linhas com o mesmo código novo: a primeira cria e a segunda atualiza. A descrição do produto não entra no CSV e não muda numa atualização.

Resposta 200:

```json
{"dryRun": true, "totalLines": 3, "validLines": 2, "invalidLines": 1, "created": 1, "updated": 1, "errors": [{"line": 4, "field": "preco", "message": "Informe o preço."}]}
```

`line` é o número da linha no arquivo, começando em 1 no cabeçalho. Cabeçalho errado, arquivo grande demais ou acima de 5.000 linhas: 400, sem gravar nada. `dryRun=false` grava só as linhas válidas.

O modelo para baixar na tela é `modelo-produtos.csv`, UTF-8 com BOM e separador `;`. O cliente recusa tamanho e quantidade de linhas antes do envio e mostra os erros por linha e por campo que a API devolve na prévia (`dryRun=true`). A confirmação chama `dryRun=false` e mostra criados, atualizados e inválidos.
