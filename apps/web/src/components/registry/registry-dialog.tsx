"use client";

import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-alert";

export function RegistryDialog({
  open,
  title,
  description,
  onClose,
  children,
  onSubmit,
  pending,
  error,
  submitLabel,
  wide,
  readOnly,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  pending?: boolean;
  error?: string | null;
  submitLabel: string;
  wide?: boolean;
  readOnly?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      description={description}
      className={wide ? "w-[min(100%-2rem,52rem)] max-h-[min(100%-1rem,52rem)]" : undefined}
    >
      <form className="grid gap-4" autoComplete="off" onSubmit={onSubmit} noValidate>
        <FormAlert message={error} />
        <fieldset disabled={readOnly} className="grid min-w-0 gap-4 border-0 p-0">
          {children}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {readOnly ? "Fechar" : "Cancelar"}
          </Button>
          {readOnly ? null : (
            <Button type="submit" loading={pending}>
              {submitLabel}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
