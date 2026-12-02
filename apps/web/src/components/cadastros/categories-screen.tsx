"use client";

import type { UseFormReturn } from "react-hook-form";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import {
  createCategory,
  getCategory,
  listCategories,
  setCategoryStatus,
  updateCategory,
  type Category,
} from "@/lib/api";
import { categorySchema, type CategoryFormValues } from "@/lib/cadastros";

const emptyCategory: CategoryFormValues = { name: "", sortOrder: 0 };

function toCategoryForm(row: Category): CategoryFormValues {
  return { name: row.name, sortOrder: row.sortOrder };
}

function CategoryFields({ register, formState }: UseFormReturn<CategoryFormValues>) {
  return (
    <>
      <Input label="Nome" error={formState.errors.name?.message} {...register("name")} />
      <Input
        label="Ordem"
        type="number"
        min={0}
        inputMode="numeric"
        error={formState.errors.sortOrder?.message}
        {...register("sortOrder", { valueAsNumber: true })}
      />
    </>
  );
}

export function CategoriesScreen() {
  return (
    <EntityScreen
      title="Categorias"
      description="Grupos do cardápio. A ordem define a sequência no salão."
      writePermission="produtos:gerenciar"
      load={listCategories}
      get={getCategory}
      create={createCategory}
      update={updateCategory}
      setStatus={setCategoryStatus}
      defaultSort="sortOrder"
      searchPlaceholder="Nome da categoria"
      empty="Nenhuma categoria encontrada com esses filtros."
      caption="Categorias da empresa"
      loadingLabel="Carregando categorias…"
      createLabel="Nova categoria"
      editTitle="Editar categoria"
      columns={[
        { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
        { key: "sortOrder", header: "Ordem", sortKey: "sortOrder", cell: (row) => row.sortOrder },
        activeColumn(),
      ]}
      schema={categorySchema}
      emptyValues={emptyCategory}
      toForm={toCategoryForm}
      toPayload={(values) => ({ name: values.name.trim(), sortOrder: values.sortOrder })}
      renderFields={CategoryFields}
      dialogDescription="O nome vale só para a empresa ativa."
    />
  );
}
