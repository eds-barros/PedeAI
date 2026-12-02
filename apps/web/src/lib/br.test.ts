import { describe, expect, it } from "vitest";
import { isValidCnpj, isValidCpf, isValidDocument, isValidPhone, maskDocument, maskPhone } from "@/lib/br";

describe("CPF, CNPJ e telefone", () => {
  it("valida dígitos e rejeita sequência repetida", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
    expect(isValidDocument("52998224725")).toBe(true);
    expect(isValidDocument("123")).toBe(false);
  });

  it("mascara telefone e documento enquanto a pessoa digita", () => {
    expect(maskPhone("11987654321")).toBe("(11) 98765-4321");
    expect(maskPhone("1133334444")).toBe("(11) 3333-4444");
    expect(isValidPhone("(11) 98765-4321")).toBe(true);
    expect(isValidPhone("119876")).toBe(false);
    expect(maskDocument("52998224725")).toBe("529.982.247-25");
    expect(maskDocument("11222333000181")).toBe("11.222.333/0001-81");
  });
});
