import { describe, expect, it } from "vitest";
import {
  categorySchema,
  customerSchema,
  optionGroupSchema,
  paymentMethodSchema,
  productFormSchema,
  productWithGroupsSchema,
} from "@/lib/cadastros";
import { productRules } from "@/lib/product-rules";

const product = {
  name: "Margherita",
  description: "",
  code: "PIZ-001",
  categoryId: "c1111111-0000-4000-8000-000000000001",
  productionSectorId: "",
  unit: "UN",
  price: "39,90",
  ncm: "",
  cfop: "",
};

describe("schemas dos cadastros", () => {
  it("exige nome, categoria, unidade e preço no produto", () => {
    expect(productRules.ncm.required).toBe(false);
    expect(productRules.cfop.required).toBe(false);
    expect(productRules.code.required).toBe(false);
    expect(productFormSchema.safeParse(product).success).toBe(true);
    expect(productFormSchema.safeParse({ ...product, price: "39.901" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...product, categoryId: "" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...product, unit: "CX" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...product, ncm: "123" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...product, ncm: "21069090" }).success).toBe(true);
    expect(productFormSchema.safeParse({ ...product, cfop: "5102" }).success).toBe(true);
    expect(productFormSchema.safeParse({ ...product, cfop: "51" }).success).toBe(false);
  });

  it("exige mínimo menor ou igual ao máximo e ao menos um item", () => {
    const group = {
      name: "Borda",
      minSelect: 0,
      maxSelect: 1,
      sortOrder: 1,
      active: true,
      options: [{ name: "Catupiry", price: "8,00", sortOrder: 1, active: true }],
    };
    expect(optionGroupSchema.safeParse(group).success).toBe(true);
    const invalid = optionGroupSchema.safeParse({ ...group, minSelect: 3, maxSelect: 1 });
    expect(invalid.success).toBe(false);
    if (!invalid.success) expect(invalid.error.issues.some((issue) => issue.path.join(".") === "maxSelect")).toBe(true);
    expect(optionGroupSchema.safeParse({ ...group, options: [] }).success).toBe(false);
    expect(optionGroupSchema.safeParse({ ...group, minSelect: -1 }).success).toBe(false);
    expect(productWithGroupsSchema.safeParse({ ...product, groups: [group] }).success).toBe(true);
  });

  it("valida categoria, cliente e forma de pagamento", () => {
    expect(categorySchema.safeParse({ name: "Pizzas", sortOrder: 1 }).success).toBe(true);
    expect(categorySchema.safeParse({ name: "", sortOrder: 1 }).success).toBe(false);
    expect(customerSchema.safeParse({ name: "Ana", phone: "", email: "", document: "", address: "" }).success).toBe(true);
    expect(customerSchema.safeParse({ name: "Ana", phone: "119876", email: "", document: "", address: "" }).success).toBe(false);
    expect(
      customerSchema.safeParse({
        name: "Ana",
        phone: "(11) 98765-4321",
        email: "ana@email.com",
        document: "529.982.247-25",
        address: "Rua 1",
      }).success,
    ).toBe(true);
    expect(
      customerSchema.safeParse({ name: "Ana", phone: "", email: "ana", document: "111.111.111-11", address: "" }).success,
    ).toBe(false);
    expect(paymentMethodSchema.safeParse({ name: "Pix", type: "PIX" }).success).toBe(true);
    expect(paymentMethodSchema.safeParse({ name: "Pix", type: "BOLETO" }).success).toBe(false);
  });
});
