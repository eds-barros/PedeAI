import { http, HttpResponse } from "msw/http";
import type { z } from "zod";
import { hasPermission, permissionsForRole, type ApiPermission, type Role } from "@/lib/permissions";
import {
  areaPayloadSchema,
  categoryPayloadSchema,
  classifyProductRecords,
  customerPayloadSchema,
  inspectProductCsv,
  optionGroupObjectSchema,
  paymentPayloadSchema,
  productPayloadSchema,
  sectorPayloadSchema,
  supplierPayloadSchema,
  tablePayloadSchema,
  zodFieldErrors,
} from "@/lib/cadastros";
import { decimalToCents } from "@/lib/money";
import { IMPORT_MAX_BYTES } from "@/lib/csv";
import { onlyDigits } from "@/lib/br";
import { readAccess } from "@/mocks/codec";
import {
  areas,
  categories,
  customers,
  optionGroups,
  paymentMethods,
  products,
  sectors,
  suppliers,
  tables,
  type DbArea,
  type DbCategory,
  type DbCustomer,
  type DbOption,
  type DbOptionGroup,
  type DbPayment,
  type DbProduct,
  type DbSector,
  type DbSupplier,
  type DbTable,
} from "@/mocks/catalog";
import { memberships } from "@/mocks/data";

type FieldError = { field: string; message: string };
type Row = { id: string; companyId: string; active: boolean; createdAt: string; updatedAt: string };

function error(statusCode: number, message: string, errors?: FieldError[]) {
  return HttpResponse.json({ statusCode, message, ...(errors ? { errors } : {}) }, { status: statusCode });
}

function nowIso() {
  return new Date().toISOString();
}

function requirePermission(request: Request, permission: ApiPermission) {
  const access = readAccess(request);
  if (!access?.companyId || !access.role) return { error: error(401, "Sessão inválida ou expirada.") } as const;
  const membership = memberships.find(
    (item) => item.userId === access.sub && item.companyId === access.companyId && item.active,
  );
  if (!membership) return { error: error(401, "Sessão inválida ou expirada.") } as const;
  if (!hasPermission(permissionsForRole(access.role as Role), permission)) {
    return { error: error(403, "Você não tem permissão para esta ação.") } as const;
  }
  return { access } as const;
}

async function readJson(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function emptyToNull(body: Record<string, unknown>, keys: string[]) {
  const next = { ...body };
  for (const key of keys) {
    if (typeof next[key] === "string" && next[key].trim() === "") next[key] = null;
  }
  return next;
}

function parseList(url: URL, sorts: string[], defaultSort: string) {
  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "20");
  const errors: FieldError[] = [];
  if (!Number.isInteger(page) || page < 1) errors.push({ field: "page", message: "Página inválida." });
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    errors.push({ field: "pageSize", message: "Tamanho de página inválido." });
  }
  const active = url.searchParams.get("active") ?? "true";
  if (active !== "true" && active !== "false" && active !== "all") {
    errors.push({ field: "active", message: "Filtro de situação inválido." });
  }
  const sort = url.searchParams.get("sort") ?? defaultSort;
  const order = url.searchParams.get("order") ?? "asc";
  if (!sorts.includes(sort)) errors.push({ field: "sort", message: "Ordenação inválida." });
  if (order !== "asc" && order !== "desc") errors.push({ field: "order", message: "Use asc ou desc." });
  if (errors.length) return { error: error(400, "Revise os filtros.", errors) } as const;
  return { page, pageSize, search: (url.searchParams.get("search") ?? "").trim().toLowerCase(), active, sort, order: order as "asc" | "desc" };
}

function compareValues(left: string | number | bigint, right: string | number | bigint) {
  if (typeof left === "bigint" && typeof right === "bigint") {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), "pt-BR", { numeric: true, sensitivity: "base" });
}

function pageOf<T>(rows: T[], page: number, pageSize: number) {
  const total = rows.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const data = rows.slice((page - 1) * pageSize, page * pageSize);
  return { data, meta: { page, pageSize, total, totalPages } };
}

type Schema = z.ZodObject<z.ZodRawShape>;

function crud<T extends Row>(config: {
  path: string;
  read: ApiPermission;
  write: ApiPermission;
  rows: T[];
  missing: string;
  schema: Schema;
  nullable?: string[];
  sorts: string[];
  defaultSort: string;
  search: (row: T, term: string) => boolean;
  sortValue: (row: T, sort: string) => string | number | bigint;
  toDto: (row: T) => unknown;
  detail?: (row: T) => unknown;
  extra?: (row: T, url: URL) => boolean;
  create: (companyId: string, data: Record<string, unknown>) => { row: T } | { errors: FieldError[]; status?: number };
  update: (row: T, data: Record<string, unknown>) => { errors: FieldError[]; status?: number } | null;
}) {
  const base = `*/api/v1${config.path}`;
  return [
    http.get(base, ({ request }) => {
      const auth = requirePermission(request, config.read);
      if ("error" in auth) return auth.error;
      const url = new URL(request.url);
      const list = parseList(url, config.sorts, config.defaultSort);
      if ("error" in list) return list.error;
      const filtered = config.rows
        .filter((row) => row.companyId === auth.access.companyId)
        .filter((row) => (config.extra ? config.extra(row, url) : true))
        .filter((row) => list.active === "all" || String(row.active) === list.active)
        .filter((row) => (list.search ? config.search(row, list.search) : true))
        .sort((left, right) => {
          const result = compareValues(config.sortValue(left, list.sort), config.sortValue(right, list.sort));
          return list.order === "asc" ? result : -result;
        });
      return HttpResponse.json(pageOf(filtered.map(config.toDto), list.page, list.pageSize) as never);
    }),
    http.post(base, async ({ request }) => {
      const auth = requirePermission(request, config.write);
      if ("error" in auth) return auth.error;
      const body = await readJson(request);
      if (!body) return error(400, "Revise os campos destacados.", [{ field: "body", message: "Corpo inválido." }]);
      const parsed = config.schema.safeParse(emptyToNull(body, config.nullable ?? []));
      if (!parsed.success) return error(400, "Revise os campos destacados.", zodFieldErrors(parsed.error));
      const created = config.create(auth.access.companyId as string, parsed.data as Record<string, unknown>);
      if ("errors" in created) return error(created.status ?? 409, created.errors[0]?.message ?? "Não foi possível salvar.", created.errors);
      return HttpResponse.json(config.toDto(created.row) as never, { status: 201 });
    }),
    http.patch(`${base}/:id/status`, async ({ request, params }) => {
      const auth = requirePermission(request, config.write);
      if ("error" in auth) return auth.error;
      const row = config.rows.find((item) => item.id === String(params.id) && item.companyId === auth.access.companyId);
      if (!row) return error(404, config.missing);
      const body = await readJson(request);
      if (typeof body?.active !== "boolean") {
        return error(400, "Informe se o registro fica ativo.", [{ field: "active", message: "Informe se o registro fica ativo." }]);
      }
      row.active = body.active;
      row.updatedAt = nowIso();
      return HttpResponse.json(config.toDto(row) as never);
    }),
    http.get(`${base}/:id`, ({ request, params }) => {
      const auth = requirePermission(request, config.read);
      if ("error" in auth) return auth.error;
      const row = config.rows.find((item) => item.id === String(params.id) && item.companyId === auth.access.companyId);
      if (!row) return error(404, config.missing);
      return HttpResponse.json((config.detail ? config.detail(row) : config.toDto(row)) as never);
    }),
    http.patch(`${base}/:id`, async ({ request, params }) => {
      const auth = requirePermission(request, config.write);
      if ("error" in auth) return auth.error;
      const row = config.rows.find((item) => item.id === String(params.id) && item.companyId === auth.access.companyId);
      if (!row) return error(404, config.missing);
      const body = await readJson(request);
      if (!body) return error(400, "Revise os campos destacados.", [{ field: "body", message: "Corpo inválido." }]);
      const parsed = config.schema.partial().safeParse(emptyToNull(body, config.nullable ?? []));
      if (!parsed.success) return error(400, "Revise os campos destacados.", zodFieldErrors(parsed.error));
      const failed = config.update(row, parsed.data as Record<string, unknown>);
      if (failed) return error(failed.status ?? 409, failed.errors[0]?.message ?? "Não foi possível salvar.", failed.errors);
      row.updatedAt = nowIso();
      return HttpResponse.json((config.detail ? config.detail(row) : config.toDto(row)) as never);
    }),
  ];
}

function sameName(left: string, right: string) {
  return left.trim().toLocaleLowerCase("pt-BR") === right.trim().toLocaleLowerCase("pt-BR");
}

function nameTaken<T extends { id: string; companyId: string; name: string }>(
  rows: T[],
  companyId: string,
  name: string,
  ignoreId?: string,
) {
  return rows.some((item) => item.companyId === companyId && item.id !== ignoreId && sameName(item.name, name));
}

function stamp(companyId: string): Row {
  const now = nowIso();
  return { id: crypto.randomUUID(), companyId, active: true, createdAt: now, updatedAt: now };
}

function categoryName(id: string | null) {
  if (!id) return null;
  const found = categories.find((item) => item.id === id);
  return found ? { id: found.id, name: found.name } : null;
}

function sectorName(id: string | null) {
  if (!id) return null;
  const found = sectors.find((item) => item.id === id);
  return found ? { id: found.id, name: found.name } : null;
}

function areaName(id: string) {
  const found = areas.find((item) => item.id === id);
  return found ? { id: found.id, name: found.name } : { id, name: "Área removida" };
}

function productDto(row: DbProduct) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    code: row.code,
    categoryId: row.categoryId,
    productionSectorId: row.productionSectorId,
    unit: row.unit,
    price: row.price,
    ncm: row.ncm,
    cfop: row.cfop,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    category: categoryName(row.categoryId),
    productionSector: sectorName(row.productionSectorId),
  };
}

function groupDto(row: DbOptionGroup) {
  return {
    id: row.id,
    productId: row.productId,
    name: row.name,
    minSelect: row.minSelect,
    maxSelect: row.maxSelect,
    sortOrder: row.sortOrder,
    active: row.active,
    options: [...row.options].sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, "pt-BR")),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function productDetail(row: DbProduct) {
  return {
    ...productDto(row),
    optionGroups: optionGroups
      .filter((group) => group.productId === row.id && group.companyId === row.companyId)
      .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, "pt-BR"))
      .map(groupDto),
  };
}

function ensureCategory(companyId: string, categoryId: unknown) {
  const found = categories.find((item) => item.id === categoryId && item.companyId === companyId);
  return found ? null : [{ field: "categoryId", message: "Escolha uma categoria desta empresa." }];
}

function ensureSector(companyId: string, sectorId: unknown) {
  if (sectorId == null) return null;
  const found = sectors.find((item) => item.id === sectorId && item.companyId === companyId);
  return found ? null : [{ field: "productionSectorId", message: "Escolha um setor desta empresa." }];
}

function ensureCode(companyId: string, code: unknown, ignoreId?: string) {
  if (typeof code !== "string" || !code.trim()) return null;
  const taken = products.some(
    (item) => item.companyId === companyId && item.id !== ignoreId && item.code && sameName(item.code, code),
  );
  return taken ? [{ field: "code", message: "Já existe um produto com este código." }] : null;
}

function mapOptions(value: unknown): { options: DbOption[] } | { errors: FieldError[] } {
  if (!Array.isArray(value)) return { errors: [{ field: "options", message: "Inclua ao menos um item." }] };
  return {
    options: value.map((option, index) => {
      const record = option as Record<string, unknown>;
      return {
        id: typeof record.id === "string" ? record.id : crypto.randomUUID(),
        name: String(record.name ?? ""),
        price: String(record.price ?? ""),
        sortOrder: Number(record.sortOrder ?? index),
        active: record.active !== false,
      };
    }),
  };
}

const categoryHandlers = crud<DbCategory>({
  path: "/categories",
  read: "produtos:ler",
  write: "produtos:gerenciar",
  rows: categories,
  missing: "Categoria não encontrada.",
  schema: categoryPayloadSchema,
  sorts: ["name", "sortOrder", "createdAt"],
  defaultSort: "sortOrder",
  search: (row, term) => row.name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "sortOrder" ? row.sortOrder : sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({ id: row.id, name: row.name, sortOrder: row.sortOrder, active: row.active, createdAt: row.createdAt, updatedAt: row.updatedAt }),
  create(companyId, data) {
    const name = String(data.name);
    if (categories.some((item) => item.companyId === companyId && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe uma categoria com este nome." }] };
    }
    const row: DbCategory = { ...stamp(companyId), name, sortOrder: Number(data.sortOrder ?? 0) };
    categories.push(row);
    return { row };
  },
  update(row, data) {
    if (typeof data.name === "string") {
      if (categories.some((item) => item.companyId === row.companyId && item.id !== row.id && sameName(item.name, data.name as string))) {
        return { errors: [{ field: "name", message: "Já existe uma categoria com este nome." }] };
      }
      row.name = data.name;
    }
    if (typeof data.sortOrder === "number") row.sortOrder = data.sortOrder;
    return null;
  },
});

const sectorHandlers = crud<DbSector>({
  path: "/production-sectors",
  read: "produtos:ler",
  write: "produtos:gerenciar",
  rows: sectors,
  missing: "Setor de produção não encontrado.",
  schema: sectorPayloadSchema,
  nullable: ["printerName"],
  sorts: ["name", "createdAt"],
  defaultSort: "name",
  search: (row, term) => row.name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({ id: row.id, name: row.name, printerName: row.printerName, active: row.active, createdAt: row.createdAt, updatedAt: row.updatedAt }),
  create(companyId, data) {
    const name = String(data.name);
    if (sectors.some((item) => item.companyId === companyId && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe um setor com este nome." }] };
    }
    const row: DbSector = { ...stamp(companyId), name, printerName: (data.printerName as string | null) ?? null };
    sectors.push(row);
    return { row };
  },
  update(row, data) {
    if (typeof data.name === "string") {
      const name = data.name;
      if (nameTaken(sectors, row.companyId, name, row.id)) {
        return { errors: [{ field: "name", message: "Já existe um setor com este nome." }] };
      }
      row.name = name;
    }
    if ("printerName" in data) row.printerName = (data.printerName as string | null) ?? null;
    return null;
  },
});

const productHandlers = crud<DbProduct>({
  path: "/products",
  read: "produtos:ler",
  write: "produtos:gerenciar",
  rows: products,
  missing: "Produto não encontrado.",
  schema: productPayloadSchema,
  nullable: ["description", "code", "productionSectorId", "ncm", "cfop"],
  sorts: ["name", "code", "price", "createdAt"],
  defaultSort: "name",
  search: (row, term) => row.name.toLowerCase().includes(term) || (row.code ?? "").toLowerCase().includes(term),
  sortValue: (row, sort) => {
    if (sort === "price") return decimalToCents(row.price) ?? 0n;
    if (sort === "code") return row.code ?? "";
    if (sort === "createdAt") return row.createdAt;
    return row.name;
  },
  toDto: productDto,
  detail: productDetail,
  create(companyId, data) {
    const invalid = ensureCategory(companyId, data.categoryId) ?? ensureSector(companyId, data.productionSectorId) ?? ensureCode(companyId, data.code);
    if (invalid) return { errors: invalid, status: invalid[0]?.field === "code" ? 409 : 400 };
    const row: DbProduct = {
      ...stamp(companyId),
      name: String(data.name),
      description: (data.description as string | null) ?? null,
      code: (data.code as string | null) ?? null,
      categoryId: String(data.categoryId),
      productionSectorId: (data.productionSectorId as string | null) ?? null,
      unit: data.unit as DbProduct["unit"],
      price: String(data.price),
      ncm: (data.ncm as string | null) ?? null,
      cfop: (data.cfop as string | null) ?? null,
    };
    products.push(row);
    return { row };
  },
  update(row, data) {
    const invalid =
      ("categoryId" in data ? ensureCategory(row.companyId, data.categoryId) : null) ??
      ("productionSectorId" in data ? ensureSector(row.companyId, data.productionSectorId) : null) ??
      ("code" in data ? ensureCode(row.companyId, data.code, row.id) : null);
    if (invalid) return { errors: invalid, status: invalid[0]?.field === "code" ? 409 : 400 };
    if (typeof data.name === "string") row.name = data.name;
    if ("description" in data) row.description = (data.description as string | null) ?? null;
    if ("code" in data) row.code = (data.code as string | null) ?? null;
    if (typeof data.categoryId === "string") row.categoryId = data.categoryId;
    if ("productionSectorId" in data) row.productionSectorId = (data.productionSectorId as string | null) ?? null;
    if (typeof data.unit === "string") row.unit = data.unit as DbProduct["unit"];
    if (typeof data.price === "string") row.price = data.price;
    if ("ncm" in data) row.ncm = (data.ncm as string | null) ?? null;
    if ("cfop" in data) row.cfop = (data.cfop as string | null) ?? null;
    return null;
  },
});

const groupHandlers = crud<DbOptionGroup>({
  path: "/product-option-groups",
  read: "produtos:ler",
  write: "produtos:gerenciar",
  rows: optionGroups,
  missing: "Grupo de adicionais não encontrado.",
  schema: optionGroupObjectSchema,
  sorts: ["name", "sortOrder", "createdAt"],
  defaultSort: "sortOrder",
  search: (row, term) => row.name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "sortOrder" ? row.sortOrder : sort === "createdAt" ? row.createdAt : row.name),
  toDto: groupDto,
  extra: (row, url) => {
    const productId = url.searchParams.get("productId");
    return productId ? row.productId === productId : true;
  },
  create(companyId, data) {
    const product = products.find((item) => item.id === data.productId && item.companyId === companyId);
    if (!product) return { errors: [{ field: "productId", message: "Escolha um produto desta empresa." }], status: 400 };
    if (Number(data.minSelect) > Number(data.maxSelect)) {
      return { errors: [{ field: "maxSelect", message: "O mínimo não pode ser maior que o máximo." }], status: 400 };
    }
    const options = mapOptions(data.options);
    if ("errors" in options) return { errors: options.errors, status: 400 };
    const row: DbOptionGroup = {
      ...stamp(companyId),
      productId: String(data.productId),
      name: String(data.name),
      minSelect: Number(data.minSelect),
      maxSelect: Number(data.maxSelect),
      sortOrder: Number(data.sortOrder),
      active: data.active !== false,
      options: options.options,
    };
    optionGroups.push(row);
    return { row };
  },
  update(row, data) {
    const minSelect = typeof data.minSelect === "number" ? data.minSelect : row.minSelect;
    const maxSelect = typeof data.maxSelect === "number" ? data.maxSelect : row.maxSelect;
    if (minSelect > maxSelect) return { errors: [{ field: "maxSelect", message: "O mínimo não pode ser maior que o máximo." }], status: 400 };
    if (typeof data.name === "string") row.name = data.name;
    row.minSelect = minSelect;
    row.maxSelect = maxSelect;
    if (typeof data.sortOrder === "number") row.sortOrder = data.sortOrder;
    if (typeof data.active === "boolean") row.active = data.active;
    if ("options" in data) {
      const options = mapOptions(data.options);
      if ("errors" in options) return { errors: options.errors, status: 400 };
      row.options = options.options;
    }
    return null;
  },
});

const areaHandlers = crud<DbArea>({
  path: "/areas",
  read: "mesas:ler",
  write: "mesas:gerenciar",
  rows: areas,
  missing: "Área não encontrada.",
  schema: areaPayloadSchema,
  sorts: ["name", "createdAt"],
  defaultSort: "name",
  search: (row, term) => row.name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({ id: row.id, name: row.name, active: row.active, createdAt: row.createdAt, updatedAt: row.updatedAt }),
  create(companyId, data) {
    const name = String(data.name);
    if (areas.some((item) => item.companyId === companyId && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe uma área com este nome." }] };
    }
    const row: DbArea = { ...stamp(companyId), name };
    areas.push(row);
    return { row };
  },
  update(row, data) {
    if (typeof data.name === "string") {
      const name = data.name;
      if (nameTaken(areas, row.companyId, name, row.id)) {
        return { errors: [{ field: "name", message: "Já existe uma área com este nome." }] };
      }
      row.name = name;
    }
    return null;
  },
});

const tableHandlers = crud<DbTable>({
  path: "/tables",
  read: "mesas:ler",
  write: "mesas:gerenciar",
  rows: tables,
  missing: "Mesa não encontrada.",
  schema: tablePayloadSchema,
  nullable: ["seats"],
  sorts: ["name", "seats", "createdAt"],
  defaultSort: "name",
  search: (row, term) => row.name.toLowerCase().includes(term) || areaName(row.areaId).name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "seats" ? (row.seats ?? -1) : sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({
    id: row.id,
    areaId: row.areaId,
    name: row.name,
    seats: row.seats,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    area: areaName(row.areaId),
  }),
  create(companyId, data) {
    const area = areas.find((item) => item.id === data.areaId && item.companyId === companyId);
    if (!area) return { errors: [{ field: "areaId", message: "Escolha uma área desta empresa." }], status: 400 };
    const name = String(data.name);
    if (tables.some((item) => item.companyId === companyId && item.areaId === area.id && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe uma mesa com este nome nesta área." }] };
    }
    const row: DbTable = { ...stamp(companyId), areaId: area.id, name, seats: (data.seats as number | null) ?? null };
    tables.push(row);
    return { row };
  },
  update(row, data) {
    const areaId = typeof data.areaId === "string" ? data.areaId : row.areaId;
    const area = areas.find((item) => item.id === areaId && item.companyId === row.companyId);
    if (!area) return { errors: [{ field: "areaId", message: "Escolha uma área desta empresa." }], status: 400 };
    const name = typeof data.name === "string" ? data.name : row.name;
    if (tables.some((item) => item.companyId === row.companyId && item.id !== row.id && item.areaId === area.id && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe uma mesa com este nome nesta área." }] };
    }
    row.areaId = area.id;
    row.name = name;
    if ("seats" in data) row.seats = (data.seats as number | null) ?? null;
    return null;
  },
});

function contactSearch(row: { name: string; document: string | null; phone: string | null; email: string | null }, term: string) {
  return [row.name, row.document ?? "", row.phone ?? "", row.email ?? ""].some((value) => value.toLowerCase().includes(term));
}

const customerHandlers = crud<DbCustomer>({
  path: "/customers",
  read: "clientes:ler",
  write: "clientes:gerenciar",
  rows: customers,
  missing: "Cliente não encontrado.",
  schema: customerPayloadSchema,
  nullable: ["phone", "email", "document", "address"],
  sorts: ["name", "createdAt"],
  defaultSort: "name",
  search: contactSearch,
  sortValue: (row, sort) => (sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    document: row.document,
    address: row.address,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }),
  create(companyId, data) {
    const document = data.document ? onlyDigits(String(data.document)) : null;
    if (document && customers.some((item) => item.companyId === companyId && item.document === document)) {
      return { errors: [{ field: "document", message: "Já existe um cliente com este documento." }] };
    }
    const row: DbCustomer = {
      ...stamp(companyId),
      name: String(data.name),
      phone: data.phone ? onlyDigits(String(data.phone)) : null,
      email: (data.email as string | null) ?? null,
      document,
      address: (data.address as string | null) ?? null,
    };
    customers.push(row);
    return { row };
  },
  update(row, data) {
    if ("document" in data) {
      const document = data.document ? onlyDigits(String(data.document)) : null;
      if (document && customers.some((item) => item.companyId === row.companyId && item.id !== row.id && item.document === document)) {
        return { errors: [{ field: "document", message: "Já existe um cliente com este documento." }] };
      }
      row.document = document;
    }
    if (typeof data.name === "string") row.name = data.name;
    if ("phone" in data) row.phone = data.phone ? onlyDigits(String(data.phone)) : null;
    if ("email" in data) row.email = (data.email as string | null) ?? null;
    if ("address" in data) row.address = (data.address as string | null) ?? null;
    return null;
  },
});

const supplierHandlers = crud<DbSupplier>({
  path: "/suppliers",
  read: "fornecedores:ler",
  write: "fornecedores:gerenciar",
  rows: suppliers,
  missing: "Fornecedor não encontrado.",
  schema: supplierPayloadSchema,
  nullable: ["document", "phone", "email"],
  sorts: ["name", "createdAt"],
  defaultSort: "name",
  search: contactSearch,
  sortValue: (row, sort) => (sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({
    id: row.id,
    name: row.name,
    document: row.document,
    phone: row.phone,
    email: row.email,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }),
  create(companyId, data) {
    const document = data.document ? onlyDigits(String(data.document)) : null;
    if (document && suppliers.some((item) => item.companyId === companyId && item.document === document)) {
      return { errors: [{ field: "document", message: "Já existe um fornecedor com este documento." }] };
    }
    const row: DbSupplier = {
      ...stamp(companyId),
      name: String(data.name),
      document,
      phone: data.phone ? onlyDigits(String(data.phone)) : null,
      email: (data.email as string | null) ?? null,
    };
    suppliers.push(row);
    return { row };
  },
  update(row, data) {
    if ("document" in data) {
      const document = data.document ? onlyDigits(String(data.document)) : null;
      if (document && suppliers.some((item) => item.companyId === row.companyId && item.id !== row.id && item.document === document)) {
        return { errors: [{ field: "document", message: "Já existe um fornecedor com este documento." }] };
      }
      row.document = document;
    }
    if (typeof data.name === "string") row.name = data.name;
    if ("phone" in data) row.phone = data.phone ? onlyDigits(String(data.phone)) : null;
    if ("email" in data) row.email = (data.email as string | null) ?? null;
    return null;
  },
});

const paymentHandlers = crud<DbPayment>({
  path: "/payment-methods",
  read: "pagamentos:ler",
  write: "pagamentos:gerenciar",
  rows: paymentMethods,
  missing: "Forma de pagamento não encontrada.",
  schema: paymentPayloadSchema,
  sorts: ["name", "type", "createdAt"],
  defaultSort: "name",
  search: (row, term) => row.name.toLowerCase().includes(term),
  sortValue: (row, sort) => (sort === "type" ? row.type : sort === "createdAt" ? row.createdAt : row.name),
  toDto: (row) => ({ id: row.id, name: row.name, type: row.type, active: row.active, createdAt: row.createdAt, updatedAt: row.updatedAt }),
  create(companyId, data) {
    const name = String(data.name);
    if (paymentMethods.some((item) => item.companyId === companyId && sameName(item.name, name))) {
      return { errors: [{ field: "name", message: "Já existe uma forma de pagamento com este nome." }] };
    }
    const row: DbPayment = { ...stamp(companyId), name, type: data.type as DbPayment["type"] };
    paymentMethods.push(row);
    return { row };
  },
  update(row, data) {
    if (typeof data.name === "string") {
      const name = data.name;
      if (nameTaken(paymentMethods, row.companyId, name, row.id)) {
        return { errors: [{ field: "name", message: "Já existe uma forma de pagamento com este nome." }] };
      }
      row.name = name;
    }
    if (typeof data.type === "string") row.type = data.type as DbPayment["type"];
    return null;
  },
});

const importHandler = http.post("*/api/v1/products/import", async ({ request }) => {
  const auth = requirePermission(request, "produtos:gerenciar");
  if ("error" in auth) return auth.error;
  const dry = new URL(request.url).searchParams.get("dryRun");
  if (dry !== "true" && dry !== "false") {
    return error(400, "Informe dryRun=true ou dryRun=false.", [{ field: "dryRun", message: "Informe dryRun=true ou dryRun=false." }]);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return error(400, "Envie o arquivo no campo file.", [{ field: "file", message: "Envie o arquivo no campo file." }]);
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return error(400, "Envie o arquivo no campo file.", [{ field: "file", message: "Envie o arquivo no campo file." }]);
  }
  if (file.size > IMPORT_MAX_BYTES) {
    return error(400, "O arquivo passa de 2 MB.", [{ field: "file", message: "O arquivo passa de 2 MB." }]);
  }
  const text = await file.text();
  const inspected = inspectProductCsv(text, file.size);
  if (inspected.errors.length) {
    return error(
      400,
      inspected.errors[0]?.message ?? "Arquivo inválido.",
      inspected.errors.map((issue) => ({ field: issue.field ?? "file", message: issue.message })),
    );
  }
  const companyId = auth.access.companyId as string;
  const classified = classifyProductRecords(inspected.records ?? [], {
    categories: categories.filter((item) => item.companyId === companyId).map((item) => ({ id: item.id, name: item.name })),
    sectors: sectors.filter((item) => item.companyId === companyId).map((item) => ({ id: item.id, name: item.name })),
    products: products.filter((item) => item.companyId === companyId).map((item) => ({ id: item.id, code: item.code })),
  });
  if (dry === "false") {
    const createdByCode = new Map<string, string>();
    for (const draft of classified.drafts) {
      const codeKey = draft.codeKey;
      const matched = draft.productId
        ? products.find((item) => item.id === draft.productId && item.companyId === companyId)
        : codeKey
          ? products.find((item) => item.id === createdByCode.get(codeKey))
          : undefined;
      if (matched) {
        matched.name = draft.payload.name;
        matched.code = draft.payload.code;
        matched.categoryId = draft.payload.categoryId;
        matched.productionSectorId = draft.payload.productionSectorId;
        matched.unit = draft.payload.unit;
        matched.price = draft.payload.price;
        matched.ncm = draft.payload.ncm;
        matched.cfop = draft.payload.cfop;
        matched.active = draft.payload.active;
        matched.updatedAt = nowIso();
        if (draft.codeKey) createdByCode.set(draft.codeKey, matched.id);
        continue;
      }
      const row: DbProduct = {
        ...stamp(companyId),
        name: draft.payload.name,
        description: null,
        code: draft.payload.code,
        categoryId: draft.payload.categoryId,
        productionSectorId: draft.payload.productionSectorId,
        unit: draft.payload.unit,
        price: draft.payload.price,
        ncm: draft.payload.ncm,
        cfop: draft.payload.cfop,
        active: draft.payload.active,
      };
      products.push(row);
      if (draft.codeKey) createdByCode.set(draft.codeKey, row.id);
    }
  }
  return HttpResponse.json({
    dryRun: dry === "true",
    totalLines: classified.totalLines,
    validLines: classified.validLines,
    invalidLines: classified.invalidLines,
    created: classified.created,
    updated: classified.updated,
    errors: classified.errors,
  });
});

export const catalogHandlers = [
  ...categoryHandlers,
  ...sectorHandlers,
  importHandler,
  ...productHandlers,
  ...groupHandlers,
  ...areaHandlers,
  ...tableHandlers,
  ...customerHandlers,
  ...supplierHandlers,
  ...paymentHandlers,
];
