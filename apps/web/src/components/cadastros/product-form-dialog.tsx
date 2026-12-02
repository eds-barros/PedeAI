"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm, type UseFormReturn } from "react-hook-form";
import { RegistryDialog } from "@/components/registry/registry-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TextArea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  ApiError,
  applyFieldErrors,
  createOptionGroup,
  createProduct,
  getProduct,
  listCategories,
  listSectors,
  setOptionGroupStatus,
  updateOptionGroup,
  updateProduct,
  type Category,
  type ProductionSector,
} from "@/lib/api";
import { onlyDigits } from "@/lib/br";
import {
  PRODUCT_UNITS,
  UNIT_LABEL,
  productWithGroupsSchema,
  type ProductWithGroupsValues,
} from "@/lib/cadastros";
import { decimalToMask, maskMoneyInput, parseMoney } from "@/lib/money";

const emptyProduct: ProductWithGroupsValues = {
  name: "",
  description: "",
  code: "",
  categoryId: "",
  productionSectorId: "",
  unit: "UN",
  price: "",
  ncm: "",
  cfop: "",
  groups: [],
};

export function ProductFormDialog({
  open,
  mode,
  productId,
  canEditGroups,
  canSeeGroups,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: "create" | "edit" | "view";
  productId?: string;
  canEditGroups: boolean;
  canSeeGroups: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const readOnly = mode === "view";
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sectors, setSectors] = useState<ProductionSector[]>([]);
  const [savedId, setSavedId] = useState<string | null>(productId ?? null);
  const [removedGroups, setRemovedGroups] = useState<string[]>([]);
  const session = `${open}:${mode}:${productId ?? ""}`;
  const [seenSession, setSeenSession] = useState(session);
  if (seenSession !== session) {
    setSeenSession(session);
    setFormError(null);
    setPending(false);
    setSavedId(productId ?? null);
    setRemovedGroups([]);
  }
  const form = useForm<ProductWithGroupsValues>({
    resolver: zodResolver(productWithGroupsSchema),
    defaultValues: emptyProduct,
  });
  const groups = useFieldArray({ control: form.control, name: "groups", keyName: "fieldId" });
  const reset = form.reset;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    reset(emptyProduct);
    listCategories({ page: 1, pageSize: 100, sort: "sortOrder", order: "asc" })
      .then((result) => {
        if (!cancelled) setCategories(result.data);
      })
      .catch(() => undefined);
    listSectors({ page: 1, pageSize: 100, sort: "name", order: "asc" })
      .then((result) => {
        if (!cancelled) setSectors(result.data);
      })
      .catch(() => undefined);
    if (!productId) return () => {
      cancelled = true;
    };
    getProduct(productId)
      .then((product) => {
        if (cancelled) return;
        reset({
          name: product.name,
          description: product.description ?? "",
          code: product.code ?? "",
          categoryId: product.categoryId,
          productionSectorId: product.productionSectorId ?? "",
          unit: product.unit,
          price: decimalToMask(product.price),
          ncm: product.ncm ?? "",
          cfop: product.cfop ?? "",
          groups: (product.optionGroups ?? []).map((group) => ({
            id: group.id,
            name: group.name,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            sortOrder: group.sortOrder,
            active: group.active,
            options: group.options.map((option) => ({
              id: option.id,
              name: option.name,
              price: decimalToMask(option.price),
              sortOrder: option.sortOrder,
              active: option.active,
            })),
          })),
        });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setFormError(caught instanceof ApiError ? caught.message : "Não foi possível carregar o produto.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, productId, reset]);

  async function onSubmit(values: ProductWithGroupsValues) {
    setPending(true);
    setFormError(null);
    const price = parseMoney(values.price);
    if (!price) {
      form.setError("price", { message: "Informe um preço válido." });
      setPending(false);
      return;
    }
    const payload = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      code: values.code.trim() || null,
      categoryId: values.categoryId,
      productionSectorId: values.productionSectorId || null,
      unit: values.unit,
      price,
      ncm: onlyDigits(values.ncm) || null,
      cfop: onlyDigits(values.cfop) || null,
    };
    let persisted = Boolean(savedId);
    try {
      const saved = savedId ? await updateProduct(savedId, payload) : await createProduct(payload);
      persisted = true;
      setSavedId(saved.id);
      if (canEditGroups) {
        for (const groupId of removedGroups) await setOptionGroupStatus(groupId, false);
        setRemovedGroups([]);
        for (const group of values.groups) {
          const body = {
            productId: saved.id,
            name: group.name.trim(),
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            sortOrder: group.sortOrder,
            active: group.active,
            options: group.options.map((option) => ({
              ...(option.id ? { id: option.id } : {}),
              name: option.name.trim(),
              price: parseMoney(option.price) ?? "0.00",
              sortOrder: option.sortOrder,
              active: option.active,
            })),
          };
          if (group.id) await updateOptionGroup(group.id, body);
          else await createOptionGroup(body);
        }
      }
      toast({ title: mode === "create" && !productId ? "Produto criado" : "Produto atualizado", description: saved.name, variant: "success" });
      onSaved();
    } catch (caught) {
      const message = applyFieldErrors(caught, form.setError);
      setFormError(message ?? (persisted ? "O produto foi salvo, mas um grupo de adicionais não pôde ser gravado." : null));
    } finally {
      setPending(false);
    }
  }

  const title = readOnly ? "Produto" : mode === "create" ? "Novo produto" : "Editar produto";

  return (
    <RegistryDialog
      open={open}
      title={title}
      description="Preço em reais, categoria obrigatória e adicionais com mínimo e máximo de escolhas."
      wide
      readOnly={readOnly}
      pending={pending}
      error={formError}
      submitLabel="Salvar"
      onClose={onClose}
      onSubmit={form.handleSubmit(onSubmit)}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Input label="Nome" error={form.formState.errors.name?.message} {...form.register("name")} />
        <Input label="Código" hint="Único na empresa. Opcional." error={form.formState.errors.code?.message} {...form.register("code")} />
        <Select label="Categoria" error={form.formState.errors.categoryId?.message} {...form.register("categoryId")}>
          <option value="">Selecione</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
              {category.active ? "" : " (inativa)"}
            </option>
          ))}
        </Select>
        <Select label="Setor de produção" error={form.formState.errors.productionSectorId?.message} {...form.register("productionSectorId")}>
          <option value="">Nenhum</option>
          {sectors.map((sector) => (
            <option key={sector.id} value={sector.id}>
              {sector.name}
              {sector.active ? "" : " (inativo)"}
            </option>
          ))}
        </Select>
        <Select label="Unidade" error={form.formState.errors.unit?.message} {...form.register("unit")}>
          {PRODUCT_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {UNIT_LABEL[unit]}
            </option>
          ))}
        </Select>
        <Controller
          control={form.control}
          name="price"
          render={({ field }) => (
            <Input
              label="Preço"
              inputMode="numeric"
              placeholder="0,00"
              value={field.value}
              onBlur={field.onBlur}
              ref={field.ref}
              error={form.formState.errors.price?.message}
              onChange={(event) => field.onChange(maskMoneyInput(event.target.value))}
            />
          )}
        />
        <Controller
          control={form.control}
          name="ncm"
          render={({ field }) => (
            <Input
              label="NCM"
              hint="8 dígitos. Opcional."
              inputMode="numeric"
              value={field.value}
              onBlur={field.onBlur}
              ref={field.ref}
              error={form.formState.errors.ncm?.message}
              onChange={(event) => field.onChange(onlyDigits(event.target.value).slice(0, 8))}
            />
          )}
        />
        <Controller
          control={form.control}
          name="cfop"
          render={({ field }) => (
            <Input
              label="CFOP"
              hint="4 dígitos. Opcional."
              inputMode="numeric"
              value={field.value}
              onBlur={field.onBlur}
              ref={field.ref}
              error={form.formState.errors.cfop?.message}
              onChange={(event) => field.onChange(onlyDigits(event.target.value).slice(0, 4))}
            />
          )}
        />
      </div>
      <TextArea label="Descrição" hint="Opcional." error={form.formState.errors.description?.message} {...form.register("description")} />

      {canSeeGroups ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Grupos de adicionais</h2>
            {canEditGroups && !readOnly ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  groups.append({
                    name: "",
                    minSelect: 0,
                    maxSelect: 1,
                    sortOrder: groups.fields.length + 1,
                    active: true,
                    options: [{ name: "", price: "", sortOrder: 1, active: true }],
                  })
                }
              >
                Adicionar grupo
              </Button>
            ) : null}
          </div>
          {groups.fields.length === 0 ? <p className="text-sm text-muted">Nenhum adicional neste produto.</p> : null}
          {groups.fields.map((group, index) => (
            <GroupEditor
              key={group.fieldId}
              index={index}
              form={form}
              readOnly={readOnly || !canEditGroups}
              onRemove={() => {
                const current = form.getValues(`groups.${index}.id`);
                if (current) setRemovedGroups((ids) => [...ids, current]);
                groups.remove(index);
              }}
            />
          ))}
        </div>
      ) : null}
    </RegistryDialog>
  );
}

function GroupEditor({
  index,
  form,
  readOnly,
  onRemove,
}: {
  index: number;
  form: UseFormReturn<ProductWithGroupsValues>;
  readOnly: boolean;
  onRemove: () => void;
}) {
  const options = useFieldArray({ control: form.control, name: `groups.${index}.options`, keyName: "fieldId" });
  const groupErrors = form.formState.errors.groups?.[index];
  return (
    <fieldset className="grid gap-3 rounded-xl border border-border p-4">
      <legend className="px-1 text-sm font-semibold">Grupo {index + 1}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Nome do grupo" error={groupErrors?.name?.message} {...form.register(`groups.${index}.name`)} />
        <Input
          label="Ordem"
          type="number"
          min={0}
          error={groupErrors?.sortOrder?.message}
          {...form.register(`groups.${index}.sortOrder`, { valueAsNumber: true })}
        />
        <Input
          label="Mínimo de escolhas"
          type="number"
          min={0}
          error={groupErrors?.minSelect?.message}
          {...form.register(`groups.${index}.minSelect`, { valueAsNumber: true })}
        />
        <Input
          label="Máximo de escolhas"
          type="number"
          min={0}
          error={groupErrors?.maxSelect?.message}
          {...form.register(`groups.${index}.maxSelect`, { valueAsNumber: true })}
        />
      </div>
      <Controller
        control={form.control}
        name={`groups.${index}.active`}
        render={({ field }) => (
          <Checkbox label="Grupo ativo" checked={field.value} disabled={readOnly} onCheckedChange={field.onChange} />
        )}
      />
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Itens</h3>
          {readOnly ? null : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => options.append({ name: "", price: "", sortOrder: options.fields.length + 1, active: true })}
            >
              Adicionar item
            </Button>
          )}
        </div>
        {typeof groupErrors?.options?.message === "string" ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {groupErrors.options.message}
          </p>
        ) : null}
        {options.fields.map((option, optionIndex) => {
          const optionError = groupErrors?.options?.[optionIndex];
          return (
            <div key={option.fieldId} className="grid gap-3 rounded-lg bg-surface-muted p-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_6rem_auto]">
              <Input label="Item" error={optionError?.name?.message} {...form.register(`groups.${index}.options.${optionIndex}.name`)} />
              <Controller
                control={form.control}
                name={`groups.${index}.options.${optionIndex}.price`}
                render={({ field }) => (
                  <Input
                    label="Preço"
                    inputMode="numeric"
                    value={field.value}
                    onBlur={field.onBlur}
                    ref={field.ref}
                    error={optionError?.price?.message}
                    onChange={(event) => field.onChange(maskMoneyInput(event.target.value))}
                  />
                )}
              />
              <Input
                label="Ordem"
                type="number"
                min={0}
                error={optionError?.sortOrder?.message}
                {...form.register(`groups.${index}.options.${optionIndex}.sortOrder`, { valueAsNumber: true })}
              />
              <div className="flex items-end gap-2">
                <Controller
                  control={form.control}
                  name={`groups.${index}.options.${optionIndex}.active`}
                  render={({ field }) => (
                    <Checkbox label="Ativo" checked={field.value} disabled={readOnly} onCheckedChange={field.onChange} />
                  )}
                />
                {readOnly ? null : (
                  <Button type="button" size="sm" variant="ghost" onClick={() => options.remove(optionIndex)} aria-label={`Remover item ${optionIndex + 1} do grupo ${index + 1}`}>
                    Remover
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {readOnly ? null : (
        <div>
          <Button type="button" variant="danger" size="sm" onClick={onRemove}>
            Remover grupo
          </Button>
        </div>
      )}
    </fieldset>
  );
}
