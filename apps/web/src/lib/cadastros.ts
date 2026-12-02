import { z } from "zod";
import { isValidDocument, isValidPhone, onlyDigits } from "@/lib/br";
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_LINES,
  mapProductCsv,
  type CsvIssue,
  type ProductCsvRecord,
} from "@/lib/csv";
import { parseMoney } from "@/lib/money";
import { fiscalMessage, productRules } from "@/lib/product-rules";

export const PRODUCT_UNITS = ["UN", "KG", "G", "L", "ML", "PORCAO"] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const UNIT_LABEL: Record<ProductUnit, string> = {
  UN: "Unidade",
  KG: "Quilograma",
  G: "Grama",
  L: "Litro",
  ML: "Mililitro",
  PORCAO: "Porção",
};

export const PAYMENT_TYPES = ["DINHEIRO", "PIX", "CREDITO", "DEBITO", "VALE", "OUTRO"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_LABEL: Record<PaymentType, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CREDITO: "Crédito",
  DEBITO: "Débito",
  VALE: "Vale",
  OUTRO: "Outro",
};

const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "Identificador inválido.",
  );

const requiredName = z.string().trim().min(1, "Informe o nome.").max(120, "Use no máximo 120 caracteres.");
const priceField = z
  .string()
  .trim()
  .min(1, "Informe o preço.")
  .refine((value) => parseMoney(value) !== null, "Informe um preço válido.");
const sortField = z.number({ error: "Informe a ordem." }).int("Use um número inteiro.").min(0, "A ordem não pode ser negativa.");

export const categorySchema = z.object({
  name: requiredName,
  sortOrder: sortField,
});

export const productionSectorSchema = z.object({
  name: requiredName,
  printerName: z.string().trim().max(80, "Use no máximo 80 caracteres."),
});

export const areaSchema = z.object({
  name: requiredName,
});

export const tableSchema = z.object({
  areaId: z.string().min(1, "Escolha a área."),
  name: requiredName,
  seats: z
    .string()
    .trim()
    .refine((value) => value === "" || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 500), {
      message: "Informe os lugares entre 1 e 500.",
    }),
});

const optionalEmail = z
  .string()
  .trim()
  .max(120, "Use no máximo 120 caracteres.")
  .refine((value) => value === "" || z.string().email().safeParse(value).success, "Informe um e-mail válido.");

const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidPhone(value), "Informe um telefone com DDD.");

const optionalDocument = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidDocument(value), "Informe um CPF ou CNPJ válido.");

export const customerSchema = z.object({
  name: requiredName,
  phone: optionalPhone,
  email: optionalEmail,
  document: optionalDocument,
  address: z.string().trim().max(200, "Use no máximo 200 caracteres."),
});

export const supplierSchema = z.object({
  name: requiredName,
  document: optionalDocument,
  phone: optionalPhone,
  email: optionalEmail,
});

export const paymentMethodSchema = z.object({
  name: requiredName,
  type: z.enum(PAYMENT_TYPES, { message: "Escolha o tipo." }),
});

const optionSchema = z.object({
  id: z.string().optional(),
  name: requiredName,
  price: priceField,
  sortOrder: sortField,
  active: z.boolean(),
});

const selectCount = (emptyMessage: string) =>
  z
    .number({ error: emptyMessage })
    .int("Use um número inteiro.")
    .min(productRules.addons.minSelect, "O valor não pode ser negativo.");

export const optionGroupSchema = z
  .object({
    id: z.string().optional(),
    name: requiredName,
    minSelect: selectCount("Informe o mínimo."),
    maxSelect: selectCount("Informe o máximo."),
    sortOrder: sortField,
    active: z.boolean(),
    options: z.array(optionSchema).min(productRules.addons.minItems, "Inclua ao menos um item."),
  })
  .refine((group) => !productRules.addons.maxAtLeastMin || group.minSelect <= group.maxSelect, {
    message: "O mínimo não pode ser maior que o máximo.",
    path: ["maxSelect"],
  });

function formCode() {
  const limited = z
    .string()
    .trim()
    .max(productRules.code.maxLength, `Use no máximo ${productRules.code.maxLength} caracteres.`);
  return productRules.code.required ? limited.min(1, "Informe o código.") : limited;
}

function formFiscal(kind: "ncm" | "cfop") {
  const rule = productRules[kind];
  return z.string().trim().refine((value) => {
    if (!value) return !rule.required;
    return new RegExp(`^\\d{${rule.digits}}$`).test(onlyDigits(value));
  }, fiscalMessage(kind));
}

export const productFormSchema = z.object({
  name: requiredName,
  description: z.string().trim().max(500, "Use no máximo 500 caracteres."),
  code: formCode(),
  categoryId: productRules.categoryRequired ? z.string().min(1, "Escolha a categoria.") : z.string(),
  productionSectorId: productRules.sectorRequired ? z.string().min(1, "Escolha o setor.") : z.string(),
  unit: z.enum(PRODUCT_UNITS, { message: "Escolha a unidade." }),
  price: priceField,
  ncm: formFiscal("ncm"),
  cfop: formFiscal("cfop"),
});

export const productWithGroupsSchema = productFormSchema.extend({
  groups: z.array(optionGroupSchema),
});

const decimalPrice = z
  .string()
  .regex(/^\d{1,8}\.\d{2}$/, "Informe o preço com duas casas, como 39.90.");

const apiOptionSchema = z.object({
  id: uuidSchema.optional(),
  name: requiredName,
  price: decimalPrice,
  sortOrder: z.number().int().min(0),
  active: z.boolean(),
});

function apiCode() {
  const limited = z.string().trim().max(productRules.code.maxLength, `Use no máximo ${productRules.code.maxLength} caracteres.`);
  if (productRules.code.required) return limited.min(1, "Informe o código.");
  return limited.nullable().optional();
}

function apiFiscal(kind: "ncm" | "cfop") {
  const rule = productRules[kind];
  const pattern = z.string().regex(new RegExp(`^\\d{${rule.digits}}$`), fiscalMessage(kind));
  return rule.required ? pattern : pattern.nullable().optional();
}

export const productPayloadSchema = z.object({
  name: requiredName,
  description: z.string().trim().max(500).nullable().optional(),
  code: apiCode(),
  categoryId: productRules.categoryRequired ? uuidSchema : uuidSchema.nullable().optional(),
  productionSectorId: productRules.sectorRequired ? uuidSchema : uuidSchema.nullable().optional(),
  unit: z.enum(PRODUCT_UNITS, { message: "Escolha a unidade." }),
  price: decimalPrice,
  ncm: apiFiscal("ncm"),
  cfop: apiFiscal("cfop"),
});

export const optionGroupObjectSchema = z.object({
  productId: uuidSchema,
  name: requiredName,
    minSelect: z.number().int().min(productRules.addons.minSelect),
    maxSelect: z.number().int().min(productRules.addons.minSelect),
  sortOrder: z.number().int().min(0),
  active: z.boolean().optional(),
    options: z.array(apiOptionSchema).min(productRules.addons.minItems, "Inclua ao menos um item."),
});

export const optionGroupPayloadSchema = optionGroupObjectSchema.refine((group) => group.minSelect <= group.maxSelect, {
  message: "O mínimo não pode ser maior que o máximo.",
  path: ["maxSelect"],
});

export const categoryPayloadSchema = z.object({
  name: requiredName,
  sortOrder: z.number().int().min(0).optional(),
});

export const sectorPayloadSchema = z.object({
  name: requiredName,
  printerName: z.string().trim().max(80).nullable().optional(),
});

export const areaPayloadSchema = z.object({
  name: requiredName,
});

export const tablePayloadSchema = z.object({
  areaId: uuidSchema,
  name: requiredName,
  seats: z.number().int().min(1).max(500).nullable().optional(),
});

export const customerPayloadSchema = z.object({
  name: requiredName,
  phone: z.string().refine((value) => value === "" || isValidPhone(value), "Informe um telefone com DDD.").nullable().optional(),
  email: optionalEmail.nullable().optional(),
  document: z.string().refine((value) => value === "" || isValidDocument(value), "Informe um CPF ou CNPJ válido.").nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
});

export const supplierPayloadSchema = z.object({
  name: requiredName,
  document: z.string().refine((value) => value === "" || isValidDocument(value), "Informe um CPF ou CNPJ válido.").nullable().optional(),
  phone: z.string().refine((value) => value === "" || isValidPhone(value), "Informe um telefone com DDD.").nullable().optional(),
  email: optionalEmail.nullable().optional(),
});

export const paymentPayloadSchema = z.object({
  name: requiredName,
  type: z.enum(PAYMENT_TYPES, { message: "Escolha o tipo." }),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;
export type ProductWithGroupsValues = z.infer<typeof productWithGroupsSchema>;
export type CategoryFormValues = z.infer<typeof categorySchema>;
export type SectorFormValues = z.infer<typeof productionSectorSchema>;
export type AreaFormValues = z.infer<typeof areaSchema>;
export type TableFormValues = z.infer<typeof tableSchema>;
export type CustomerFormValues = z.infer<typeof customerSchema>;
export type SupplierFormValues = z.infer<typeof supplierSchema>;
export type PaymentFormValues = z.infer<typeof paymentMethodSchema>;
export type OptionGroupFormValues = z.infer<typeof optionGroupSchema>;

export type ImportCatalog = {
  categories: { id: string; name: string }[];
  sectors: { id: string; name: string }[];
  products: { id: string; code: string | null }[];
};

export type ImportDraft = {
  line: number;
  action: "create" | "update";
  /** Id já gravado. Linha que atualiza um código criado neste mesmo arquivo deixa o id vazio e repete `codeKey`. */
  productId?: string;
  codeKey: string | null;
  payload: {
    name: string;
    code: string | null;
    categoryId: string;
    productionSectorId: string | null;
    unit: ProductUnit;
    price: string;
    ncm: string | null;
    cfop: string | null;
    active: boolean;
  };
};

const ACTIVE_TRUE = new Set(["sim", "s", "true", "1", "ativo", "ativa"]);
const ACTIVE_FALSE = new Set(["nao", "não", "n", "false", "0", "inativo", "inativa"]);

function normalizeUnit(value: string): ProductUnit | null {
  const token = value.trim().toUpperCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  if (token === "PORCAO") return "PORCAO";
  return PRODUCT_UNITS.find((unit) => unit === token) ?? null;
}

function digitsOrNull(value: string, kind: "ncm" | "cfop") {
  const rule = productRules[kind];
  if (!value.trim()) return rule.required ? ({ error: true as const }) : { value: null as string | null };
  const digits = onlyDigits(value);
  if (digits.length !== rule.digits) return { error: true as const };
  return { value: digits };
}

export function classifyProductRecords(records: ProductCsvRecord[], catalog: ImportCatalog) {
  const errors: CsvIssue[] = [];
  const drafts: ImportDraft[] = [];
  const knownCodes = new Map<string, string>();
  for (const product of catalog.products) {
    if (product.code) knownCodes.set(product.code.trim().toLowerCase(), product.id);
  }
  const categories = new Map(catalog.categories.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const sectors = new Map(catalog.sectors.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const invalidLines = new Set<number>();

  for (const record of records) {
    const { values, line } = record;
    const lineErrors: CsvIssue[] = [];
    if (!values.nome) lineErrors.push({ line, field: "nome", message: "Informe o nome." });
    const price = values.preco ? parseMoney(values.preco) : null;
    if (productRules.priceRequired && !values.preco) lineErrors.push({ line, field: "preco", message: "Informe o preço." });
    else if (values.preco && !price) lineErrors.push({ line, field: "preco", message: "Informe o preço." });
    const unit = values.unidade ? normalizeUnit(values.unidade) : null;
    if (productRules.unitRequired && !unit) {
      lineErrors.push({ line, field: "unidade", message: "Escolha a unidade: UN, KG, G, L, ML ou PORCAO." });
    } else if (values.unidade && !unit) {
      lineErrors.push({ line, field: "unidade", message: "Escolha a unidade: UN, KG, G, L, ML ou PORCAO." });
    }
    const categoryId = values.categoria ? categories.get(values.categoria.trim().toLowerCase()) : undefined;
    if (productRules.categoryRequired && !values.categoria) lineErrors.push({ line, field: "categoria", message: "Informe a categoria." });
    else if (values.categoria && !categoryId) lineErrors.push({ line, field: "categoria", message: "Categoria não encontrada nesta empresa." });
    let sectorId: string | null = null;
    if (productRules.sectorRequired && !values.setor) {
      lineErrors.push({ line, field: "setor", message: "Informe o setor de produção." });
    } else if (values.setor) {
      sectorId = sectors.get(values.setor.trim().toLowerCase()) ?? null;
      if (!sectorId) lineErrors.push({ line, field: "setor", message: "Setor de produção não encontrado nesta empresa." });
    }
    const code = values.codigo.trim();
    if (productRules.code.required && !code) lineErrors.push({ line, field: "codigo", message: "Informe o código." });
    const ncm = digitsOrNull(values.ncm, "ncm");
    if ("error" in ncm) lineErrors.push({ line, field: "ncm", message: fiscalMessage("ncm") });
    const cfop = digitsOrNull(values.cfop, "cfop");
    if ("error" in cfop) lineErrors.push({ line, field: "cfop", message: fiscalMessage("cfop") });
    let active = true;
    if (values.ativo) {
      const token = values.ativo.trim().toLowerCase();
      if (ACTIVE_TRUE.has(token)) active = true;
      else if (ACTIVE_FALSE.has(token)) active = false;
      else lineErrors.push({ line, field: "ativo", message: "Use sim ou não." });
    }
    if (lineErrors.length || !price || !unit || !categoryId) {
      invalidLines.add(line);
      errors.push(...lineErrors);
      continue;
    }
    const codeKey = code.toLowerCase();
    const existingId = code ? knownCodes.get(codeKey) : undefined;
    const draft: ImportDraft = {
      line,
      action: existingId ? "update" : "create",
      productId: existingId && !existingId.startsWith("pending-") ? existingId : undefined,
      codeKey: code ? codeKey : null,
      payload: {
        name: values.nome.trim(),
        code: code || null,
        categoryId,
        productionSectorId: sectorId,
        unit,
        price,
        ncm: "value" in ncm && ncm.value ? ncm.value : null,
        cfop: "value" in cfop && cfop.value ? cfop.value : null,
        active,
      },
    };
    drafts.push(draft);
    if (code && !existingId) knownCodes.set(codeKey, `pending-${line}`);
    else if (code && existingId) knownCodes.set(codeKey, existingId);
  }

  return {
    drafts,
    errors,
    totalLines: records.length,
    validLines: drafts.length,
    invalidLines: invalidLines.size,
    created: drafts.filter((draft) => draft.action === "create").length,
    updated: drafts.filter((draft) => draft.action === "update").length,
  };
}

export function inspectProductCsv(text: string, byteLength: number) {
  if (byteLength > IMPORT_MAX_BYTES) {
    return { errors: [{ line: 1, field: "file", message: "O arquivo passa de 2 MB." }] as CsvIssue[] };
  }
  const mapped = mapProductCsv(text);
  if (mapped.errors.length) return { errors: mapped.errors, records: [] as ProductCsvRecord[] };
  if (mapped.records.length > IMPORT_MAX_LINES) {
    return {
      records: mapped.records,
      errors: [{ line: 1, field: "file", message: "O arquivo passa de 5.000 linhas." }] as CsvIssue[],
    };
  }
  return { records: mapped.records, errors: [] as CsvIssue[] };
}

export function zodFieldErrors(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));
}
