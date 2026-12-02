import { describe, expect, it } from "vitest";
import { decimalToCents, decimalToMask, formatBrl, maskMoneyInput, parseMoney } from "@/lib/money";

describe("dinheiro em string decimal", () => {
  it("aceita vírgula, ponto e milhar sem usar float", () => {
    expect(parseMoney("39,90")).toBe("39.90");
    expect(parseMoney("39.90")).toBe("39.90");
    expect(parseMoney("39.9")).toBe("39.90");
    expect(parseMoney("R$ 1.234,56")).toBe("1234.56");
    expect(parseMoney("1,234.56")).toBe("1234.56");
    expect(parseMoney("10")).toBe("10.00");
    expect(parseMoney("0,5")).toBe("0.50");
    expect(parseMoney("12.34,56")).toBeNull();
    expect(parseMoney("39.901")).toBeNull();
    expect(parseMoney("-1,00")).toBeNull();
  });

  it("mascara a digitação como centavos e formata BRL", () => {
    expect(maskMoneyInput("3990")).toBe("39,90");
    expect(maskMoneyInput("5")).toBe("0,05");
    expect(decimalToMask("1234.50")).toBe("1.234,50");
    expect(formatBrl("39.90")).toBe("R$ 39,90");
    expect(decimalToCents("39.90")).toBe(3990n);
    expect(decimalToCents("10.00")).toBe(1000n);
  });
});
