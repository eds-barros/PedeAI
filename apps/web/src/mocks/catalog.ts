import { LANCHONETE_ID, PIZZARIA_ID } from "@/mocks/demo-accounts";
import type { PaymentType, ProductUnit } from "@/lib/cadastros";

const STAMP = "2026-03-01T15:00:00.000Z";

type Stamp = {
  id: string;
  companyId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DbCategory = Stamp & { name: string; sortOrder: number };
export type DbSector = Stamp & { name: string; printerName: string | null };
export type DbProduct = Stamp & {
  name: string;
  description: string | null;
  code: string | null;
  categoryId: string;
  productionSectorId: string | null;
  unit: ProductUnit;
  price: string;
  ncm: string | null;
  cfop: string | null;
};
export type DbOption = { id: string; name: string; price: string; sortOrder: number; active: boolean };
export type DbOptionGroup = Stamp & {
  productId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  options: DbOption[];
};
export type DbArea = Stamp & { name: string };
export type DbTable = Stamp & { areaId: string; name: string; seats: number | null };
export type DbCustomer = Stamp & {
  name: string;
  phone: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
};
export type DbSupplier = Stamp & {
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
};
export type DbPayment = Stamp & { name: string; type: PaymentType };

export const categories: DbCategory[] = [];
export const sectors: DbSector[] = [];
export const products: DbProduct[] = [];
export const optionGroups: DbOptionGroup[] = [];
export const areas: DbArea[] = [];
export const tables: DbTable[] = [];
export const customers: DbCustomer[] = [];
export const suppliers: DbSupplier[] = [];
export const paymentMethods: DbPayment[] = [];

function hid(slot: "1" | "2", n: number) {
  const head = slot === "1" ? "c1111111" : "c2222222";
  return `${head}-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function base(companyId: string, id: string, active = true): Stamp {
  return { id, companyId, active, createdAt: STAMP, updatedAt: STAMP };
}

function seedPizzaria() {
  const slot = "1" as const;
  const companyId = PIZZARIA_ID;
  const pizzas = hid(slot, 1);
  const bebidas = hid(slot, 2);
  const sobremesas = hid(slot, 3);
  const entradas = hid(slot, 4);
  const fora = hid(slot, 5);
  categories.push(
    { ...base(companyId, pizzas), name: "Pizzas", sortOrder: 1 },
    { ...base(companyId, bebidas), name: "Bebidas", sortOrder: 2 },
    { ...base(companyId, sobremesas), name: "Sobremesas", sortOrder: 3 },
    { ...base(companyId, entradas), name: "Entradas", sortOrder: 4 },
    { ...base(companyId, fora, false), name: "Fora de cardápio", sortOrder: 9 },
  );
  const forno = hid(slot, 10);
  const bar = hid(slot, 11);
  const confeitaria = hid(slot, 12);
  sectors.push(
    { ...base(companyId, forno), name: "Forno", printerName: "Cozinha quente" },
    { ...base(companyId, bar), name: "Bar", printerName: "Bar" },
    { ...base(companyId, confeitaria), name: "Confeitaria", printerName: null },
  );

  const menu: Array<[number, string, string, string, string, string, string | null, string | null, boolean]> = [
    [20, "Água com gás", "BEB-003", bebidas, bar, "5.00", null, null, true],
    [21, "Água mineral", "BEB-002", bebidas, bar, "4.50", null, null, true],
    [22, "Bruschetta", "ENT-001", entradas, forno, "22.00", null, null, true],
    [23, "Calabresa", "PIZ-002", pizzas, forno, "42.90", "21069090", "5102", true],
    [24, "Coca-Cola", "BEB-001", bebidas, bar, "7.00", null, null, true],
    [25, "Coca-Cola zero", "BEB-004", bebidas, bar, "7.00", null, null, true],
    [26, "Frango com catupiry", "PIZ-004", pizzas, forno, "46.90", "21069090", "5102", true],
    [27, "Margherita", "PIZ-001", pizzas, forno, "39.90", "21069090", "5102", true],
    [28, "Petit gâteau", "SOB-002", sobremesas, confeitaria, "18.00", null, null, true],
    [29, "Portuguesa", "PIZ-003", pizzas, forno, "45.90", "21069090", "5102", true],
    [30, "Pudim", "SOB-001", sobremesas, confeitaria, "14.00", null, null, true],
    [31, "Quatro queijos", "PIZ-005", pizzas, forno, "48.00", "21069090", "5102", true],
    [32, "Suco de laranja", "BEB-005", bebidas, bar, "9.50", null, null, true],
    [33, "Tiramisu", "SOB-003", sobremesas, confeitaria, "16.00", null, null, true],
    [34, "Pizza de teste", "PIZ-099", fora, forno, "10.00", null, null, false],
  ];
  for (const [n, name, code, categoryId, sectorId, price, ncm, cfop, active] of menu) {
    products.push({
      ...base(companyId, hid(slot, n), active),
      name,
      description: name === "Margherita" ? "Molho de tomate, muçarela e manjericão." : null,
      code,
      categoryId,
      productionSectorId: sectorId,
      unit: "UN",
      price,
      ncm,
      cfop,
    });
  }

  const margherita = hid(slot, 27);
  const calabresa = hid(slot, 23);
  optionGroups.push(
    {
      ...base(companyId, hid(slot, 300)),
      productId: margherita,
      name: "Borda",
      minSelect: 0,
      maxSelect: 1,
      sortOrder: 1,
      options: [
        { id: hid(slot, 400), name: "Sem borda", price: "0.00", sortOrder: 1, active: true },
        { id: hid(slot, 401), name: "Catupiry", price: "8.00", sortOrder: 2, active: true },
        { id: hid(slot, 402), name: "Cheddar", price: "8.00", sortOrder: 3, active: true },
      ],
    },
    {
      ...base(companyId, hid(slot, 301)),
      productId: margherita,
      name: "Adicionais",
      minSelect: 0,
      maxSelect: 3,
      sortOrder: 2,
      options: [
        { id: hid(slot, 403), name: "Bacon", price: "6.00", sortOrder: 1, active: true },
        { id: hid(slot, 404), name: "Azeitona", price: "4.00", sortOrder: 2, active: true },
        { id: hid(slot, 405), name: "Cebola", price: "3.00", sortOrder: 3, active: true },
      ],
    },
    {
      ...base(companyId, hid(slot, 302)),
      productId: calabresa,
      name: "Borda",
      minSelect: 0,
      maxSelect: 1,
      sortOrder: 1,
      options: [
        { id: hid(slot, 406), name: "Sem borda", price: "0.00", sortOrder: 1, active: true },
        { id: hid(slot, 407), name: "Catupiry", price: "8.00", sortOrder: 2, active: true },
      ],
    },
  );

  const salao = hid(slot, 80);
  const varanda = hid(slot, 81);
  const balcao = hid(slot, 82);
  areas.push(
    { ...base(companyId, salao), name: "Salão" },
    { ...base(companyId, varanda), name: "Varanda" },
    { ...base(companyId, balcao), name: "Balcão" },
  );
  for (let index = 1; index <= 6; index += 1) {
    tables.push({ ...base(companyId, hid(slot, 100 + index)), areaId: salao, name: `Mesa ${index}`, seats: 4 });
  }
  for (let index = 1; index <= 3; index += 1) {
    tables.push({ ...base(companyId, hid(slot, 110 + index)), areaId: varanda, name: `Mesa ${index}`, seats: 2 });
  }
  tables.push({ ...base(companyId, hid(slot, 120)), areaId: balcao, name: "Balcão 1", seats: 1 });

  customers.push(
    {
      ...base(companyId, hid(slot, 150)),
      name: "Ana Souza",
      phone: "11987654321",
      email: "ana.souza@email.com",
      document: "52998224725",
      address: "Rua das Flores, 120, São Paulo",
    },
    {
      ...base(companyId, hid(slot, 151)),
      name: "Bruno Lima",
      phone: "1133334444",
      email: null,
      document: null,
      address: null,
    },
    {
      ...base(companyId, hid(slot, 152)),
      name: "Padaria Central Ltda",
      phone: "11999998888",
      email: "compras@padaria.local",
      document: "11222333000181",
      address: "Avenida Paulista, 1000",
    },
  );
  suppliers.push(
    {
      ...base(companyId, hid(slot, 170)),
      name: "Laticínios Serra",
      document: "22333444000192",
      phone: "1144445555",
      email: "vendas@serra.local",
    },
    {
      ...base(companyId, hid(slot, 171)),
      name: "Hortifruti do Mercado",
      document: null,
      phone: "11911112222",
      email: null,
    },
  );
  paymentMethods.push(
    { ...base(companyId, hid(slot, 180)), name: "Dinheiro", type: "DINHEIRO" },
    { ...base(companyId, hid(slot, 181)), name: "Pix", type: "PIX" },
    { ...base(companyId, hid(slot, 182)), name: "Cartão de crédito", type: "CREDITO" },
    { ...base(companyId, hid(slot, 183)), name: "Cartão de débito", type: "DEBITO" },
    { ...base(companyId, hid(slot, 184)), name: "Vale refeição", type: "VALE" },
  );
}

function seedLanchonete() {
  const slot = "2" as const;
  const companyId = LANCHONETE_ID;
  const lanches = hid(slot, 1);
  const bebidas = hid(slot, 2);
  categories.push(
    { ...base(companyId, lanches), name: "Lanches", sortOrder: 1 },
    { ...base(companyId, bebidas), name: "Bebidas", sortOrder: 2 },
  );
  const chapa = hid(slot, 10);
  sectors.push({ ...base(companyId, chapa), name: "Chapa", printerName: "Cozinha" });
  products.push(
    {
      ...base(companyId, hid(slot, 20)),
      name: "X-Burger",
      description: null,
      code: "LAN-001",
      categoryId: lanches,
      productionSectorId: chapa,
      unit: "UN",
      price: "22.00",
      ncm: null,
      cfop: null,
    },
    {
      ...base(companyId, hid(slot, 21)),
      name: "Suco natural",
      description: null,
      code: "LAN-010",
      categoryId: bebidas,
      productionSectorId: null,
      unit: "UN",
      price: "8.00",
      ncm: null,
      cfop: null,
    },
  );
  const salao = hid(slot, 80);
  areas.push({ ...base(companyId, salao), name: "Salão" });
  tables.push({ ...base(companyId, hid(slot, 100)), areaId: salao, name: "Mesa 1", seats: 4 });
  customers.push({
    ...base(companyId, hid(slot, 150)),
    name: "Carla Mendes",
    phone: "11912341234",
    email: null,
    document: null,
    address: null,
  });
  suppliers.push({
    ...base(companyId, hid(slot, 170)),
    name: "Distribuidora Norte",
    document: null,
    phone: null,
    email: "norte@email.com",
  });
  paymentMethods.push(
    { ...base(companyId, hid(slot, 180)), name: "Dinheiro", type: "DINHEIRO" },
    { ...base(companyId, hid(slot, 181)), name: "Pix", type: "PIX" },
  );
}

export function seedCatalog() {
  categories.length = 0;
  sectors.length = 0;
  products.length = 0;
  optionGroups.length = 0;
  areas.length = 0;
  tables.length = 0;
  customers.length = 0;
  suppliers.length = 0;
  paymentMethods.length = 0;
  seedPizzaria();
  seedLanchonete();
}

seedCatalog();
