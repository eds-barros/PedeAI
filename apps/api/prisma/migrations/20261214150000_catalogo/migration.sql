-- Catálogo da Sprint 2: setores de produção e campos de produto (código, unidade, NCM, CFOP).
-- categoria_id passa a ser obrigatório. O seed sempre preenche; se um banco tiver produto
-- sem categoria, associe uma categoria a ele antes de aplicar esta migration.

-- CreateEnum
CREATE TYPE "UnidadeProduto" AS ENUM ('UN', 'KG', 'G', 'L', 'ML', 'PORCAO');

-- DropForeignKey
ALTER TABLE "produtos" DROP CONSTRAINT "produtos_categoria_id_fkey";

-- AlterTable
ALTER TABLE "produtos" ADD COLUMN     "cfop" TEXT,
ADD COLUMN     "codigo" TEXT,
ADD COLUMN     "ncm" TEXT,
ADD COLUMN     "setor_producao_id" UUID,
ADD COLUMN     "unidade" "UnidadeProduto" NOT NULL DEFAULT 'UN',
ALTER COLUMN "categoria_id" SET NOT NULL;

-- CreateTable
CREATE TABLE "setores_producao" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "impressora" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "setores_producao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "setores_producao_empresa_id_nome_key" ON "setores_producao"("empresa_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "produtos_empresa_id_codigo_key" ON "produtos"("empresa_id", "codigo");

-- AddForeignKey
ALTER TABLE "setores_producao" ADD CONSTRAINT "setores_producao_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categorias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produtos" ADD CONSTRAINT "produtos_setor_producao_id_fkey" FOREIGN KEY ("setor_producao_id") REFERENCES "setores_producao"("id") ON DELETE SET NULL ON UPDATE CASCADE;
