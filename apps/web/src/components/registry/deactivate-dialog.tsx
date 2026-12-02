"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-alert";

export function DeactivateDialog({
  open,
  name,
  active,
  onClose,
  onConfirm,
  pending,
  error,
}: {
  open: boolean;
  name: string;
  active: boolean;
  onClose: () => void;
  onConfirm: () => void;
  pending?: boolean;
  error?: string | null;
}) {
  const action = active ? "Desativar" : "Reativar";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`${action} ${name}?`}
      description={
        active
          ? "O registro sai das listas de ativos e pode ser reativado depois."
          : "O registro volta a aparecer nas listas de ativos."
      }
    >
      <FormAlert message={error} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" variant={active ? "danger" : "primary"} loading={pending} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </Dialog>
  );
}
