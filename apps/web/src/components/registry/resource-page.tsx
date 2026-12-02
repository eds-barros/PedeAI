"use client";

import type { ReactNode } from "react";
import { DataTable } from "@/components/registry/data-table";
import type { ResourceList } from "@/components/registry/use-resource-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Column } from "@/components/ui/table";

export function ResourcePage<T extends { id: string }>({
  title,
  description,
  heading = "h1",
  actions,
  list,
  columns,
  caption,
  empty,
  searchPlaceholder,
  loadingLabel,
  children,
}: {
  title: string;
  description?: string;
  heading?: "h1" | "h2";
  actions?: ReactNode;
  list: ResourceList<T>;
  columns: Column<T>[];
  caption: string;
  empty: string;
  searchPlaceholder: string;
  loadingLabel: string;
  children?: ReactNode;
}) {
  const Title = heading;
  const from = list.meta && list.meta.total > 0 ? (list.meta.page - 1) * list.meta.pageSize + 1 : 0;
  const to = list.meta ? Math.min(list.meta.page * list.meta.pageSize, list.meta.total) : 0;
  const totalPages = list.meta?.totalPages ?? 0;

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Title className={heading === "h1" ? "text-3xl font-semibold tracking-tight" : "text-2xl font-semibold tracking-tight"}>
            {title}
          </Title>
          {description ? <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>

      <form
        role="search"
        className="grid gap-4 rounded-2xl border border-border bg-surface p-4 shadow-card md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]"
        onSubmit={(event) => event.preventDefault()}
      >
        <Input
          label="Buscar"
          placeholder={searchPlaceholder}
          value={list.search}
          onChange={(event) => list.setSearch(event.target.value)}
        />
        <Select
          label="Situação"
          value={list.active}
          onChange={(event) => list.setActive(event.target.value as "true" | "false" | "all")}
        >
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
          <option value="all">Todos</option>
        </Select>
      </form>

      {list.error ? (
        <div role="alert" className="rounded-2xl border border-danger bg-surface px-4 py-4">
          <p className="text-sm font-medium text-danger">{list.error}</p>
          <Button type="button" className="mt-3" variant="secondary" size="sm" onClick={list.reload}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      <div aria-busy={list.loading || undefined}>
        {list.loading && list.rows.length === 0 && !list.error ? (
          <p role="status" className="text-sm text-muted">
            {loadingLabel}
          </p>
        ) : list.error && list.rows.length === 0 ? null : (
          <DataTable
            columns={columns}
            data={list.rows}
            rowKey={(row) => row.id}
            caption={caption}
            empty={empty}
            sort={{ sort: list.sort, order: list.order, onSort: list.toggleSort }}
            onSortChange={list.setSortOrder}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" role="status">
          {list.meta ? `Mostrando ${from}–${to} de ${list.meta.total}` : "—"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Por página</span>
            <select
              className="h-9 rounded-lg border border-border-strong bg-surface px-2"
              value={list.pageSize}
              onChange={(event) => list.setPageSize(Number(event.target.value))}
            >
              {[10, 20, 50].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <nav aria-label={`Paginação de ${title}`} className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={list.page <= 1} onClick={() => list.setPage((current) => current - 1)}>
              Anterior
            </Button>
            <span className="text-sm">
              {totalPages === 0 ? "Página 0 de 0" : `Página ${list.meta?.page ?? list.page} de ${totalPages}`}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={totalPages === 0 || list.page >= totalPages}
              onClick={() => list.setPage((current) => current + 1)}
            >
              Próxima
            </Button>
          </nav>
        </div>
      </div>
      {children}
    </section>
  );
}
