-- Grupos de adicionais (tamanho, borda, extras) e seus itens. Só cria tabelas.
-- CreateTable
CREATE TABLE "grupos_adicionais" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "produto_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "min_selecao" INTEGER NOT NULL DEFAULT 0,
    "max_selecao" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grupos_adicionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opcoes_adicionais" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "grupo_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "preco" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opcoes_adicionais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grupos_adicionais_empresa_id_produto_id_idx" ON "grupos_adicionais"("empresa_id", "produto_id");

-- CreateIndex
CREATE UNIQUE INDEX "grupos_adicionais_produto_id_nome_key" ON "grupos_adicionais"("produto_id", "nome");

-- CreateIndex
CREATE INDEX "opcoes_adicionais_grupo_id_idx" ON "opcoes_adicionais"("grupo_id");

-- AddForeignKey
ALTER TABLE "grupos_adicionais" ADD CONSTRAINT "grupos_adicionais_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grupos_adicionais" ADD CONSTRAINT "grupos_adicionais_produto_id_fkey" FOREIGN KEY ("produto_id") REFERENCES "produtos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opcoes_adicionais" ADD CONSTRAINT "opcoes_adicionais_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opcoes_adicionais" ADD CONSTRAINT "opcoes_adicionais_grupo_id_fkey" FOREIGN KEY ("grupo_id") REFERENCES "grupos_adicionais"("id") ON DELETE CASCADE ON UPDATE CASCADE;

