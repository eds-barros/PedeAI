"use client";

import { useEffect, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createArea,
  createTable,
  getArea,
  getTable,
  listAreas,
  listTables,
  setAreaStatus,
  setTableStatus,
  updateArea,
  updateTable,
  type Area,
  type DiningTable,
} from "@/lib/api";
import { areaSchema, tableSchema, type AreaFormValues, type TableFormValues } from "@/lib/cadastros";
import { useAuth } from "@/lib/auth/auth-context";
import { hasPermission } from "@/lib/permissions";

const emptyArea: AreaFormValues = { name: "" };
const emptyTable: TableFormValues = { areaId: "", name: "", seats: "" };

function toAreaForm(row: Area): AreaFormValues {
  return { name: row.name };
}

function toTableForm(row: DiningTable): TableFormValues {
  return { areaId: row.areaId, name: row.name, seats: row.seats == null ? "" : String(row.seats) };
}

function AreaFields({ register, formState }: UseFormReturn<AreaFormValues>) {
  return <Input label="Nome" error={formState.errors.name?.message} {...register("name")} />;
}

function TableFields({ form }: { form: UseFormReturn<TableFormValues> }) {
  const [options, setOptions] = useState<Area[]>([]);
  useEffect(() => {
    let cancelled = false;
    listAreas({ page: 1, pageSize: 100, sort: "name", order: "asc" })
      .then((result) => {
        if (!cancelled) setOptions(result.data);
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Select label="Área" error={form.formState.errors.areaId?.message} {...form.register("areaId")}>
        <option value="">Selecione</option>
        {options.map((area) => (
          <option key={area.id} value={area.id}>
            {area.name}
            {area.active ? "" : " (inativa)"}
          </option>
        ))}
      </Select>
      <Input label="Nome" error={form.formState.errors.name?.message} {...form.register("name")} />
      <Input
        label="Lugares"
        hint="Opcional."
        inputMode="numeric"
        error={form.formState.errors.seats?.message}
        {...form.register("seats")}
      />
    </>
  );
}

export function AreasScreen() {
  const { role, permissions } = useAuth();
  const canSeeTables = hasPermission(permissions, "mesas:ler", role);
  return (
    <div className="grid gap-12">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Áreas e mesas</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          O salão, a varanda e o balcão, com as mesas de cada área. Caixa e garçom consultam; administração e gerência cadastram.
        </p>
      </header>
      <EntityScreen
        title="Áreas"
        heading="h2"
        description="Espaços da casa."
        writePermission="mesas:gerenciar"
        load={listAreas}
        get={getArea}
        create={createArea}
        update={updateArea}
        setStatus={setAreaStatus}
        defaultSort="name"
        searchPlaceholder="Nome da área"
        empty="Nenhuma área encontrada com esses filtros."
        caption="Áreas da empresa"
        loadingLabel="Carregando áreas…"
        createLabel="Nova área"
        editTitle="Editar área"
        columns={[
          { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
          activeColumn(),
        ]}
        schema={areaSchema}
        emptyValues={emptyArea}
        toForm={toAreaForm}
        toPayload={(values) => ({ name: values.name.trim() })}
        renderFields={AreaFields}
      />
      {canSeeTables ? (
      <EntityScreen
        title="Mesas"
        heading="h2"
        description="A busca também encontra o nome da área."
        writePermission="mesas:gerenciar"
        load={listTables}
        get={getTable}
        create={createTable}
        update={updateTable}
        setStatus={setTableStatus}
        defaultSort="name"
        searchPlaceholder="Mesa ou área"
        empty="Nenhuma mesa encontrada com esses filtros."
        caption="Mesas da empresa"
        loadingLabel="Carregando mesas…"
        createLabel="Nova mesa"
        editTitle="Editar mesa"
        columns={[
          { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
          { key: "area", header: "Área", cell: (row) => row.area?.name ?? "—" },
          { key: "seats", header: "Lugares", sortKey: "seats", cell: (row) => row.seats ?? "—" },
          activeColumn(),
        ]}
        schema={tableSchema}
        emptyValues={emptyTable}
        toForm={toTableForm}
        toPayload={(values) => ({
          areaId: values.areaId,
          name: values.name.trim(),
          seats: values.seats.trim() ? Number(values.seats) : null,
        })}
        renderFields={(form) => <TableFields form={form} />}
      />
      ) : null}
    </div>
  );
}
