import { api } from "@/lib/api/client";
import type { PageMeta, Paginated } from "@/lib/api/types";
import type { PaymentType, ProductUnit } from "@/lib/cadastros";

export type ListQuery = {
  page: number;
  pageSize: number;
  search?: string;
  active?: "true" | "false" | "all";
  sort?: string;
  order?: "asc" | "desc";
};

export type NamedRef = { id: string; name: string };

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductionSector = {
  id: string;
  name: string;
  printerName: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductOption = {
  id: string;
  name: string;
  price: string;
  sortOrder: number;
  active: boolean;
};

export type ProductOptionGroup = {
  id: string;
  productId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  active: boolean;
  options: ProductOption[];
  createdAt: string;
  updatedAt: string;
};

export type Product = {
  id: string;
  name: string;
  description: string | null;
  code: string | null;
  categoryId: string;
  productionSectorId: string | null;
  unit: ProductUnit;
  price: string;
  ncm: string | null;
  cfop: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  category?: NamedRef;
  productionSector?: NamedRef | null;
  optionGroups?: ProductOptionGroup[];
};

export type Area = {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DiningTable = {
  id: string;
  areaId: string;
  name: string;
  seats: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  area?: NamedRef;
};

export type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Supplier = {
  id: string;
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PaymentMethod = {
  id: string;
  name: string;
  type: PaymentType;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductImportResult = {
  dryRun: boolean;
  totalLines: number;
  validLines: number;
  invalidLines: number;
  created: number;
  updated: number;
  errors: { line: number; field?: string; message: string }[];
};

export type CategoryInput = { name: string; sortOrder?: number };
export type SectorInput = { name: string; printerName?: string | null };
export type ProductInput = {
  name: string;
  description?: string | null;
  code?: string | null;
  categoryId: string;
  productionSectorId?: string | null;
  unit: ProductUnit;
  price: string;
  ncm?: string | null;
  cfop?: string | null;
};
export type OptionGroupInput = {
  productId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  active?: boolean;
  options: { id?: string; name: string; price: string; sortOrder: number; active: boolean }[];
};
export type AreaInput = { name: string };
export type TableInput = { areaId: string; name: string; seats?: number | null };
export type CustomerInput = {
  name: string;
  phone?: string | null;
  email?: string | null;
  document?: string | null;
  address?: string | null;
};
export type SupplierInput = {
  name: string;
  document?: string | null;
  phone?: string | null;
  email?: string | null;
};
export type PaymentInput = { name: string; type: PaymentType };

function queryString(query: ListQuery & { productId?: string }) {
  const params = new URLSearchParams();
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  if (query.search) params.set("search", query.search);
  if (query.active) params.set("active", query.active);
  if (query.sort) params.set("sort", query.sort);
  if (query.order) params.set("order", query.order);
  if (query.productId) params.set("productId", query.productId);
  return params.toString();
}

function resource<T, W>(path: string) {
  return {
    list(query: ListQuery, signal?: AbortSignal) {
      return api<Paginated<T>>(`${path}?${queryString(query)}`, { signal });
    },
    get(id: string) {
      return api<T>(`${path}/${id}`);
    },
    create(input: W) {
      return api<T>(path, { method: "POST", body: JSON.stringify(input) });
    },
    update(id: string, input: Partial<W>) {
      return api<T>(`${path}/${id}`, { method: "PATCH", body: JSON.stringify(input) });
    },
    setStatus(id: string, active: boolean) {
      return api<T>(`${path}/${id}/status`, { method: "PATCH", body: JSON.stringify({ active }) });
    },
  };
}

const categoriesApi = resource<Category, CategoryInput>("/categories");
const sectorsApi = resource<ProductionSector, SectorInput>("/production-sectors");
const productsApi = resource<Product, ProductInput>("/products");
const groupsApi = resource<ProductOptionGroup, OptionGroupInput>("/product-option-groups");
const areasApi = resource<Area, AreaInput>("/areas");
const tablesApi = resource<DiningTable, TableInput>("/tables");
const customersApi = resource<Customer, CustomerInput>("/customers");
const suppliersApi = resource<Supplier, SupplierInput>("/suppliers");
const paymentsApi = resource<PaymentMethod, PaymentInput>("/payment-methods");

export const listCategories = categoriesApi.list;
export const getCategory = categoriesApi.get;
export const createCategory = categoriesApi.create;
export const updateCategory = categoriesApi.update;
export const setCategoryStatus = categoriesApi.setStatus;

export const listSectors = sectorsApi.list;
export const getSector = sectorsApi.get;
export const createSector = sectorsApi.create;
export const updateSector = sectorsApi.update;
export const setSectorStatus = sectorsApi.setStatus;

export const listProducts = productsApi.list;
export const getProduct = productsApi.get;
export const createProduct = productsApi.create;
export const updateProduct = productsApi.update;
export const setProductStatus = productsApi.setStatus;

export function listOptionGroups(query: ListQuery & { productId?: string }, signal?: AbortSignal) {
  return api<Paginated<ProductOptionGroup>>(`/product-option-groups?${queryString(query)}`, { signal });
}
export const getOptionGroup = groupsApi.get;
export const createOptionGroup = groupsApi.create;
export const updateOptionGroup = groupsApi.update;
export const setOptionGroupStatus = groupsApi.setStatus;

export const listAreas = areasApi.list;
export const getArea = areasApi.get;
export const createArea = areasApi.create;
export const updateArea = areasApi.update;
export const setAreaStatus = areasApi.setStatus;

export const listTables = tablesApi.list;
export const getTable = tablesApi.get;
export const createTable = tablesApi.create;
export const updateTable = tablesApi.update;
export const setTableStatus = tablesApi.setStatus;

export const listCustomers = customersApi.list;
export const getCustomer = customersApi.get;
export const createCustomer = customersApi.create;
export const updateCustomer = customersApi.update;
export const setCustomerStatus = customersApi.setStatus;

export const listSuppliers = suppliersApi.list;
export const getSupplier = suppliersApi.get;
export const createSupplier = suppliersApi.create;
export const updateSupplier = suppliersApi.update;
export const setSupplierStatus = suppliersApi.setStatus;

export const listPaymentMethods = paymentsApi.list;
export const getPaymentMethod = paymentsApi.get;
export const createPaymentMethod = paymentsApi.create;
export const updatePaymentMethod = paymentsApi.update;
export const setPaymentMethodStatus = paymentsApi.setStatus;

export function importProducts(file: File, dryRun: boolean) {
  const body = new FormData();
  body.append("file", file);
  return api<ProductImportResult>(`/products/import?dryRun=${dryRun ? "true" : "false"}`, {
    method: "POST",
    body,
  });
}

export type { PageMeta };
