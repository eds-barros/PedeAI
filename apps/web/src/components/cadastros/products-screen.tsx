"use client";

import { useState } from "react";
import { ImportPanel } from "@/components/cadastros/import-panel";
import { ProductFormDialog } from "@/components/cadastros/product-form-dialog";
import { DeactivateDialog } from "@/components/registry/deactivate-dialog";
import { ResourcePage } from "@/components/registry/resource-page";
import { RowActions, StatusText } from "@/components/registry/status-cell";
import { useResourceList } from "@/components/registry/use-resource-list";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { Column } from "@/components/ui/table";
import { ApiError, listProducts, setProductStatus, type Product } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";
import { UNIT_LABEL, type ProductUnit } from "@/lib/cadastros";
import { formatBrl } from "@/lib/money";
import { hasPermission } from "@/lib/permissions";

export function ProductsScreen() {
  const [importing, setImporting] = useState(false);
  if (importing) {
    return <ImportPanel onClose={() => setImporting(false)} onImported={() => undefined} />;
  }
  return <ProductList onImport={() => setImporting(true)} />;
}

function ProductList({ onImport }: { onImport: () => void }) {
  const { role, permissions } = useAuth();
  const canManage = hasPermission(permissions, "produtos:gerenciar", role);
  const canEditGroups = hasPermission(permissions, "produtos:gerenciar", role);
  const canSeeGroups = hasPermission(permissions, "produtos:ler", role);
  const list = useResourceList(listProducts, "name", { pageSize: 10 });
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [statusRow, setStatusRow] = useState<Product | null>(null);
  const toast = useToast();
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusPending, setStatusPending] = useState(false);

  const columns: Column<Product>[] = [
    { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
    { key: "code", header: "Código", sortKey: "code", cell: (row) => row.code || "—" },
    { key: "category", header: "Categoria", cell: (row) => row.category?.name ?? "—" },
    { key: "price", header: "Preço", sortKey: "price", cell: (row) => formatBrl(row.price) },
    { key: "unit", header: "Unidade", cell: (row) => UNIT_LABEL[row.unit as ProductUnit] ?? row.unit },
    { key: "active", header: "Situação", cell: (row) => <StatusText active={row.active} /> },
    {
      key: "actions",
      header: "Ações",
      mobile: "stack",
      cell: (row) => (
        <RowActions
          canManage={canManage}
          active={row.active}
          onEdit={() => setEditingId(row.id)}
          onView={() => setViewId(row.id)}
          onStatus={() => setStatusRow(row)}
        />
      ),
    },
  ];

  return (
    <ResourcePage
      title="Produtos"
      description="Itens do cardápio, com categoria, setor de produção e grupos de adicionais."
      list={list}
      columns={columns}
      caption="Produtos da empresa"
      empty="Nenhum produto encontrado com esses filtros."
      searchPlaceholder="Nome ou código"
      loadingLabel="Carregando produtos…"
      actions={
        <>
          {canManage ? (
            <Button type="button" variant="secondary" onClick={onImport}>
              Importar CSV
            </Button>
          ) : null}
          {canManage ? (
            <Button type="button" onClick={() => setCreating(true)}>
              Novo produto
            </Button>
          ) : null}
        </>
      }
    >
      <ProductFormDialog
        open={creating || Boolean(editingId) || Boolean(viewId)}
        mode={viewId ? "view" : creating ? "create" : "edit"}
        productId={editingId ?? viewId ?? undefined}
        canEditGroups={canEditGroups}
        canSeeGroups={canSeeGroups}
        onClose={() => {
          setCreating(false);
          setEditingId(null);
          setViewId(null);
        }}
        onSaved={() => {
          setCreating(false);
          setEditingId(null);
          setViewId(null);
          list.reload();
        }}
      />
      <DeactivateDialog
        open={Boolean(statusRow)}
        name={statusRow?.name ?? "produto"}
        active={statusRow?.active ?? true}
        pending={statusPending}
        error={statusError}
        onClose={() => {
          setStatusRow(null);
          setStatusError(null);
        }}
        onConfirm={() => {
          if (!statusRow) return;
          setStatusPending(true);
          setStatusError(null);
          setProductStatus(statusRow.id, !statusRow.active)
            .then(() => {
              toast({
                title: statusRow.active ? "Produto desativado" : "Produto reativado",
                description: statusRow.name,
                variant: "success",
              });
              setStatusRow(null);
              list.reload();
            })
            .catch((caught: unknown) => {
              setStatusError(caught instanceof ApiError ? caught.message : "Não foi possível alterar a situação.");
            })
            .finally(() => setStatusPending(false));
        }}
      />
    </ResourcePage>
  );
}
