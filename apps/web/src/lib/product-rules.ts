/**
 * Regras de produto ainda em decisão com o Edson.
 * Schemas Zod, o CSV e o mock leem só este módulo.
 * Para tornar NCM, CFOP ou o código obrigatórios, mude o `required` aqui.
 */

export const productRules = {
  ncm: { required: false, digits: 8 },
  cfop: { required: false, digits: 4 },
  /** Código interno (SKU). Opcional até o Edson fechar se o campo passa a ser obrigatório. */
  code: { required: false, maxLength: 40 },
  priceRequired: true,
  categoryRequired: true,
  sectorRequired: false,
  unitRequired: true,
  addons: {
    minItems: 1,
    minSelect: 0,
    maxAtLeastMin: true,
  },
  csv: {
    maxBytes: 2 * 1024 * 1024,
    maxDataLines: 5000,
    columns: ["nome", "codigo", "categoria", "setor", "unidade", "preco", "ncm", "cfop", "ativo"] as const,
  },
} as const;

export function fiscalLabel(kind: "ncm" | "cfop") {
  return kind === "ncm" ? "NCM" : "CFOP";
}

export function fiscalMessage(kind: "ncm" | "cfop") {
  const rule = productRules[kind];
  return `O ${fiscalLabel(kind)} tem ${rule.digits} dígitos.`;
}
