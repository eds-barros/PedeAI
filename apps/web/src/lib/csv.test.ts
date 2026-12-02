import { describe, expect, it } from "vitest";
import { classifyProductRecords } from "@/lib/cadastros";
import { detectSeparator, mapProductCsv, parseCsv, stripBom } from "@/lib/csv";

const catalog = {
  categories: [{ id: "cat-pizzas", name: "Pizzas" }],
  sectors: [{ id: "sec-forno", name: "Forno" }],
  products: [{ id: "prod-1", code: "PIZ-001" }],
};

describe("parser de CSV", () => {
  it("remove BOM, aceita ; e , e preserva campo entre aspas", () => {
    const semicolon = parseCsv("\uFEFFnome;codigo\nPizza;PIZ-1\n");
    expect(stripBom("\uFEFFabc")).toBe("abc");
    expect(semicolon.separator).toBe(";");
    expect(semicolon.rows[1]?.cells).toEqual(["Pizza", "PIZ-1"]);
    expect(semicolon.rows[1]?.line).toBe(2);

    const comma = `\uFEFFnome,codigo,categoria,setor,unidade,preco,ncm,cfop,ativo
"Pizza, especial",PIZ-9,Pizzas,Forno,UN,"39,90",,,sim
`;
    expect(detectSeparator(comma.split("\n")[0] ?? "")).toBe(",");
    const mapped = mapProductCsv(comma);
    expect(mapped.errors).toEqual([]);
    expect(mapped.records[0]?.values.nome).toBe("Pizza, especial");
    expect(mapped.records[0]?.values.preco).toBe("39,90");
    expect(mapped.records[0]?.line).toBe(2);
  });

  it("ignora linha vazia e aponta cabeçalho incompleto", () => {
    const mapped = mapProductCsv("nome;codigo\n\nPizza;PIZ-1\n");
    expect(mapped.errors[0]?.message).toContain("Faltam as colunas");
    const valid = mapProductCsv("nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo\n\nMargherita;PIZ-001;Pizzas;Forno;UN;39,90;;;sim\n");
    expect(valid.records).toHaveLength(1);
    expect(valid.records[0]?.line).toBe(3);
  });

  it("classifica criação, atualização e erros por campo", () => {
    const text = [
      "nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo",
      "Margherita;PIZ-001;Pizzas;Forno;UN;39,90;21069090;5102;sim",
      "Calabresa;PIZ-002;Pizzas;;un;42.90;;;não",
      "Calabresa de novo;PIZ-002;Pizzas;Forno;UN;43,00;;;sim",
      ";PIZ-003;Pizzas;Forno;UN;;2106;;talvez",
      "Sem categoria;PIZ-004;Doces;Forno;UN;10,00;;;sim",
    ].join("\n");
    const mapped = mapProductCsv(text);
    const result = classifyProductRecords(mapped.records, catalog);
    expect(result.totalLines).toBe(5);
    expect(result.created).toBe(1);
    expect(result.updated).toBe(2);
    expect(result.invalidLines).toBe(2);
    expect(result.validLines + result.invalidLines).toBe(result.totalLines);
    expect(result.drafts.map((draft) => draft.action)).toEqual(["update", "create", "update"]);
    expect(result.drafts[0]?.productId).toBe("prod-1");
    expect(result.drafts[0]?.payload.price).toBe("39.90");
    expect(result.drafts[1]?.payload.price).toBe("42.90");
    expect(result.drafts[1]?.payload.unit).toBe("UN");
    expect(result.drafts[1]?.payload.active).toBe(false);
    expect(result.drafts[1]?.payload.productionSectorId).toBeNull();
    expect(result.drafts[2]?.productId).toBeUndefined();
    expect(result.drafts[2]?.codeKey).toBe("piz-002");
    const fields = result.errors.map((issue) => `${issue.line}:${issue.field}`);
    expect(fields).toContain("5:nome");
    expect(fields).toContain("5:preco");
    expect(fields).toContain("5:ncm");
    expect(fields).toContain("5:ativo");
    expect(fields).toContain("6:categoria");
  });
});
