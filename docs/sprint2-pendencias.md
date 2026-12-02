# Sprint 2 — pendências de documentação

Conferido na main em 2 de dezembro de 2026. Não há pull request aberto com os cadastros nem com o importador. Nada abaixo foi inventado: as seções ficam pendentes até o PR do backend.

## Swagger dos cadastros — pendente

Ainda não dá para revisar tag, operação, exemplo de DTO, resposta e erro dos cadastros novos.

`apps/api/src/app.module.ts` registra Saúde, Auth, Empresas, Usuários e Papéis. Não há controller de categorias, produtos, adicionais, mesas, clientes, fornecedores, formas de pagamento ou setores. O schema tem as tabelas `Categoria` e `Produto`, e o enum `FormaPagamento` em `MovimentoCaixa`, sem rota HTTP.

Quando o PR do backend existir, a revisão parte dele, sem reescrever o que o dev já documentou no Swagger. O que a main tem hoje de Auth, empresas, usuários e papéis continua em [API.md](API.md).

## CSV de importação de produtos — pendente

Não há importador de CSV em `apps/api`. Colunas, tipos, obrigatoriedade, separador, encoding, validação e erros não estão no código.

Não existe `docs/examples/produtos-exemplo.csv`. O arquivo de exemplo só entra quando o importador existir e o CSV passar na validação desse código.
