"use client";

import { Table, type Column, type TableSort } from "@/components/ui/table";

export function DataTable<T>({
  columns,
  data,
  rowKey,
  caption,
  empty,
  sort,
  onSortChange,
}: {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string;
  caption: string;
  empty: string;
  sort?: TableSort;
  onSortChange?: (sort: string, order: "asc" | "desc") => void;
}) {
  const sortable = columns.filter((column) => column.sortKey);
  return (
    <div className="grid gap-3">
      {sort && onSortChange && sortable.length > 0 ? (
        <label className="grid gap-1 text-sm md:hidden">
          <span className="font-medium">Ordenar por</span>
          <select
            className="h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm"
            value={`${sort.sort}:${sort.order}`}
            onChange={(event) => {
              const [key, direction] = event.target.value.split(":");
              if (!key || (direction !== "asc" && direction !== "desc")) return;
              onSortChange(key, direction);
            }}
          >
            {sortable.flatMap((column) => [
              <option key={`${column.sortKey}:asc`} value={`${column.sortKey}:asc`}>
                {column.header}, crescente
              </option>,
              <option key={`${column.sortKey}:desc`} value={`${column.sortKey}:desc`}>
                {column.header}, decrescente
              </option>,
            ])}
          </select>
        </label>
      ) : null}
      <Table columns={columns} data={data} rowKey={rowKey} caption={caption} empty={empty} sort={sort} />
    </div>
  );
}
