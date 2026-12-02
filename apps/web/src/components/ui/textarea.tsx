"use client";

import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Field } from "@/components/ui/field";

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
};

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { id, label, hint, error, className, ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      {({ id: controlId, invalid, describedBy }) => (
        <textarea
          id={controlId}
          ref={ref}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "min-h-24 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60",
            invalid && "border-danger",
            className,
          )}
          {...props}
        />
      )}
    </Field>
  );
});
