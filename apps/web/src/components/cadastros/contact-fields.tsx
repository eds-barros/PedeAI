"use client";

import type { FieldPath, FieldValues, UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { maskDocument, maskPhone } from "@/lib/br";

export function MaskedInput<T extends FieldValues>({
  form,
  name,
  label,
  mask,
  hint,
}: {
  form: UseFormReturn<T>;
  name: FieldPath<T>;
  label: string;
  mask: (value: string) => string;
  hint?: string;
}) {
  const error = form.formState.errors[name]?.message;
  return (
    <Input
      label={label}
      hint={hint}
      inputMode="numeric"
      autoComplete="off"
      error={typeof error === "string" ? error : undefined}
      {...form.register(name, {
        onChange(event) {
          event.target.value = mask(event.target.value);
        },
      })}
    />
  );
}

export function PhoneField<T extends FieldValues>(props: { form: UseFormReturn<T>; name: FieldPath<T> }) {
  return <MaskedInput {...props} label="Telefone" mask={maskPhone} hint="Com DDD. Opcional." />;
}

export function DocumentField<T extends FieldValues>(props: { form: UseFormReturn<T>; name: FieldPath<T> }) {
  return <MaskedInput {...props} label="CPF ou CNPJ" mask={maskDocument} hint="Opcional." />;
}
