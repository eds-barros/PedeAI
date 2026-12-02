"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, type ReactNode } from "react";
import { useForm, type DefaultValues, type FieldValues, type Resolver, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { DeactivateDialog } from "@/components/registry/deactivate-dialog";
import { RegistryDialog } from "@/components/registry/registry-dialog";
import { ResourcePage } from "@/components/registry/resource-page";
import { RowActions, StatusText } from "@/components/registry/status-cell";
import { useResourceList } from "@/components/registry/use-resource-list";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { Column } from "@/components/ui/table";
import { ApiError, applyFieldErrors, type ListQuery, type Paginated } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";
import { hasPermission, type ApiPermission } from "@/lib/permissions";

type Named = { id: string; name: string; active: boolean };

export function EntityScreen<TForm extends FieldValues, TRow extends Named, TPayload>({
  title,
  description,
  heading,
  writePermission,
  load,
  get,
  create,
  update,
  setStatus,
  defaultSort,
  pageSize,
  searchPlaceholder,
  empty,
  caption,
  loadingLabel,
  createLabel,
  editTitle,
  columns,
  schema,
  emptyValues,
  toForm,
  toPayload,
  renderFields,
  dialogDescription,
}: {
  title: string;
  description: string;
  heading?: "h1" | "h2";
  writePermission: ApiPermission;
  load: (query: ListQuery, signal: AbortSignal) => Promise<Paginated<TRow>>;
  get: (id: string) => Promise<TRow>;
  create: (input: TPayload) => Promise<TRow>;
  update: (id: string, input: TPayload) => Promise<TRow>;
  setStatus: (id: string, active: boolean) => Promise<TRow>;
  defaultSort: string;
  pageSize?: number;
  searchPlaceholder: string;
  empty: string;
  caption: string;
  loadingLabel: string;
  createLabel: string;
  editTitle: string;
  columns: Column<TRow>[];
  schema: z.ZodType<TForm>;
  emptyValues: DefaultValues<TForm>;
  toForm: (row: TRow) => TForm;
  toPayload: (values: TForm) => TPayload;
  renderFields: (form: UseFormReturn<TForm>) => ReactNode;
  dialogDescription?: string;
}) {
  const { role, permissions } = useAuth();
  const canManage = hasPermission(permissions, writePermission, role);
  const list = useResourceList(load, defaultSort, { pageSize });
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusRow, setStatusRow] = useState<TRow | null>(null);

  const tableColumns: Column<TRow>[] = [
    ...columns,
    ...(canManage
      ? [
          {
            key: "actions",
            header: "Ações",
            mobile: "stack" as const,
            cell: (row: TRow) => (
              <RowActions
                canManage
                active={row.active}
                onEdit={() => setEditingId(row.id)}
                onStatus={() => setStatusRow(row)}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <ResourcePage
      title={title}
      description={description}
      heading={heading}
      list={list}
      columns={tableColumns}
      caption={caption}
      empty={empty}
      searchPlaceholder={searchPlaceholder}
      loadingLabel={loadingLabel}
      actions={
        canManage ? (
          <Button type="button" onClick={() => setCreating(true)}>
            {createLabel}
          </Button>
        ) : null
      }
    >
      <RecordDialog
        open={creating || Boolean(editingId)}
        title={creating ? createLabel : editTitle}
        description={dialogDescription}
        id={editingId}
        schema={schema}
        emptyValues={emptyValues}
        get={get}
        toForm={toForm}
        toPayload={toPayload}
        create={create}
        update={update}
        renderFields={renderFields}
        onClose={() => {
          setCreating(false);
          setEditingId(null);
        }}
        onSaved={() => {
          setCreating(false);
          setEditingId(null);
          if (creating) list.setPage(1);
          list.reload();
        }}
      />
      <StatusAction
        row={statusRow}
        setStatus={setStatus}
        onClose={() => setStatusRow(null)}
        onSaved={() => {
          setStatusRow(null);
          list.reload();
        }}
      />
    </ResourcePage>
  );
}

function RecordDialog<TForm extends FieldValues, TRow, TPayload>({
  open,
  title,
  description,
  id,
  schema,
  emptyValues,
  get,
  toForm,
  toPayload,
  create,
  update,
  renderFields,
  onClose,
  onSaved,
}: {
  open: boolean;
  title: string;
  description?: string;
  id: string | null;
  schema: z.ZodType<TForm>;
  emptyValues: DefaultValues<TForm>;
  get: (id: string) => Promise<TRow>;
  toForm: (row: TRow) => TForm;
  toPayload: (values: TForm) => TPayload;
  create: (input: TPayload) => Promise<unknown>;
  update: (id: string, input: TPayload) => Promise<unknown>;
  renderFields: (form: UseFormReturn<TForm>) => ReactNode;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const session = `${open}:${id ?? ""}`;
  const [seenSession, setSeenSession] = useState(session);
  if (seenSession !== session) {
    setSeenSession(session);
    setFormError(null);
    setPending(false);
  }
  const form = useForm<TForm>({
    resolver: zodResolver(schema as never) as unknown as Resolver<TForm>,
    defaultValues: emptyValues,
  });
  const reset = form.reset;
  const setError = form.setError;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    if (!id) {
      reset(emptyValues);
      return;
    }
    get(id)
      .then((row) => {
        if (!cancelled) reset(toForm(row));
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setFormError(caught instanceof ApiError ? caught.message : "Não foi possível carregar o registro.");
      });
    return () => {
      cancelled = true;
    };
  }, [emptyValues, get, id, open, reset, toForm]);

  async function onSubmit(values: TForm) {
    setPending(true);
    setFormError(null);
    try {
      const payload = toPayload(values);
      if (id) await update(id, payload);
      else await create(payload);
      toast({ title: id ? "Registro atualizado" : "Registro criado", variant: "success" });
      onSaved();
    } catch (caught) {
      setFormError(applyFieldErrors(caught, setError));
    } finally {
      setPending(false);
    }
  }

  return (
    <RegistryDialog
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      pending={pending}
      error={formError}
      submitLabel="Salvar"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {renderFields(form)}
    </RegistryDialog>
  );
}

function StatusAction<TRow extends Named>({
  row,
  setStatus,
  onClose,
  onSaved,
}: {
  row: TRow | null;
  setStatus: (id: string, active: boolean) => Promise<unknown>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!row) return;
    setPending(true);
    setError(null);
    try {
      await setStatus(row.id, !row.active);
      toast({
        title: row.active ? "Registro desativado" : "Registro reativado",
        description: row.name,
        variant: "success",
      });
      onSaved();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Não foi possível alterar a situação.");
    } finally {
      setPending(false);
    }
  }

  return (
    <DeactivateDialog
      open={Boolean(row)}
      name={row?.name ?? "registro"}
      active={row?.active ?? true}
      pending={pending}
      error={error}
      onClose={onClose}
      onConfirm={() => {
        void confirm();
      }}
    />
  );
}

export function activeColumn<T extends { active: boolean }>(): Column<T> {
  return { key: "active", header: "Situação", cell: (row) => <StatusText active={row.active} /> };
}
