import { Button } from "@/components/ui/button";

export function StatusText({ active }: { active: boolean }) {
  return <span>{active ? "Ativo" : "Inativo"}</span>;
}

export function RowActions({
  canManage,
  onEdit,
  onView,
  onStatus,
  active,
}: {
  canManage: boolean;
  onEdit?: () => void;
  onView?: () => void;
  onStatus?: () => void;
  active?: boolean;
}) {
  if (!canManage && !onView) return null;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {canManage && onEdit ? (
        <Button type="button" size="sm" variant="secondary" onClick={onEdit}>
          Editar
        </Button>
      ) : null}
      {!canManage && onView ? (
        <Button type="button" size="sm" variant="secondary" onClick={onView}>
          Ver
        </Button>
      ) : null}
      {canManage && onStatus ? (
        <Button type="button" size="sm" variant={active ? "danger" : "secondary"} onClick={onStatus}>
          {active ? "Desativar" : "Reativar"}
        </Button>
      ) : null}
    </div>
  );
}
