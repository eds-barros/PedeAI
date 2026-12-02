"use client";

import type { UseFormReturn } from "react-hook-form";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import {
  createSector,
  getSector,
  listSectors,
  setSectorStatus,
  updateSector,
  type ProductionSector,
} from "@/lib/api";
import { productionSectorSchema, type SectorFormValues } from "@/lib/cadastros";

const emptySector: SectorFormValues = { name: "", printerName: "" };

function toSectorForm(row: ProductionSector): SectorFormValues {
  return { name: row.name, printerName: row.printerName ?? "" };
}

function SectorFields({ register, formState }: UseFormReturn<SectorFormValues>) {
  return (
    <>
      <Input label="Nome" error={formState.errors.name?.message} {...register("name")} />
      <Input
        label="Impressora"
        hint="Opcional. Nome da impressora desta praça."
        error={formState.errors.printerName?.message}
        {...register("printerName")}
      />
    </>
  );
}

export function SectorsScreen() {
  return (
    <EntityScreen
      title="Setores de produção"
      description="Praças que preparam os pedidos. O produto pode apontar para um setor."
      writePermission="produtos:gerenciar"
      load={listSectors}
      get={getSector}
      create={createSector}
      update={updateSector}
      setStatus={setSectorStatus}
      defaultSort="name"
      searchPlaceholder="Nome do setor"
      empty="Nenhum setor encontrado com esses filtros."
      caption="Setores de produção da empresa"
      loadingLabel="Carregando setores…"
      createLabel="Novo setor"
      editTitle="Editar setor"
      columns={[
        { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
        { key: "printer", header: "Impressora", cell: (row) => row.printerName || "—" },
        activeColumn(),
      ]}
      schema={productionSectorSchema}
      emptyValues={emptySector}
      toForm={toSectorForm}
      toPayload={(values) => ({ name: values.name.trim(), printerName: values.printerName.trim() || null })}
      renderFields={SectorFields}
    />
  );
}
