import { productRules } from "@/lib/product-rules";

export const PRODUCT_CSV_COLUMNS = productRules.csv.columns;

export type ProductCsvColumn = (typeof PRODUCT_CSV_COLUMNS)[number];

export const IMPORT_MAX_BYTES = productRules.csv.maxBytes;
export const IMPORT_MAX_LINES = productRules.csv.maxDataLines;

export const PRODUCT_CSV_TEMPLATE = `\uFEFFnome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo
Pizza Margherita;PIZ-001;Pizzas;Forno;UN;39,90;21069090;5102;sim
Suco de laranja;BEB-010;Bebidas;Bar;UN;9,50;;;sim
`;

export type CsvRow = {
  line: number;
  cells: string[];
};

export function stripBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function detectSeparator(headerLine: string): ";" | "," {
  const semicolons = countSeparator(headerLine, ";");
  const commas = countSeparator(headerLine, ",");
  if (semicolons === 0 && commas === 0) return ";";
  return semicolons >= commas ? ";" : ",";
}

function countSeparator(line: string, separator: string) {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
      continue;
    }
    if (!quoted && char === separator) count += 1;
  }
  return count;
}

/** Lê CSV com separador ; ou , e campos entre aspas. A linha é a do arquivo, começando em 1. */
export function parseCsv(text: string, separator?: ";" | ","): { separator: ";" | ","; rows: CsvRow[] } {
  const source = stripBom(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const newline = source.indexOf("\n");
  const headerLine = newline === -1 ? source : source.slice(0, newline);
  const sep = separator ?? detectSeparator(headerLine);
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let field = "";
  let quoted = false;
  let line = 1;

  const pushRow = () => {
    cells.push(field);
    rows.push({ line, cells });
    cells = [];
    field = "";
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else {
        field += char;
        if (char === "\n") line += 1;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === sep) {
      cells.push(field);
      field = "";
      continue;
    }
    if (char === "\n") {
      pushRow();
      line += 1;
      continue;
    }
    field += char;
  }
  if (field.length > 0 || cells.length > 0) pushRow();
  return { separator: sep, rows };
}

export type ProductCsvRecord = {
  line: number;
  values: Record<ProductCsvColumn, string>;
};

export type CsvIssue = {
  line: number;
  field?: string;
  message: string;
};

export function mapProductCsv(text: string): { records: ProductCsvRecord[]; errors: CsvIssue[] } {
  const parsed = parseCsv(text);
  const header = parsed.rows[0];
  if (!header || header.cells.every((cell) => cell.trim() === "")) {
    return { records: [], errors: [{ line: 1, message: "O arquivo não tem cabeçalho." }] };
  }
  const names = header.cells.map((cell) => cell.trim().toLowerCase());
  const missing = PRODUCT_CSV_COLUMNS.filter((column) => !names.includes(column));
  const unknown = names.filter((name) => name && !PRODUCT_CSV_COLUMNS.includes(name as ProductCsvColumn));
  if (missing.length || unknown.length) {
    const parts = [
      missing.length ? `Faltam as colunas ${missing.join(", ")}.` : "",
      unknown.length ? `Colunas não reconhecidas: ${unknown.join(", ")}.` : "",
    ].filter(Boolean);
    return { records: [], errors: [{ line: header.line, message: parts.join(" ") }] };
  }
  const indexes = Object.fromEntries(PRODUCT_CSV_COLUMNS.map((column) => [column, names.indexOf(column)])) as Record<
    ProductCsvColumn,
    number
  >;
  const records: ProductCsvRecord[] = [];
  for (const row of parsed.rows.slice(1)) {
    if (row.cells.every((cell) => cell.trim() === "")) continue;
    const values = {} as Record<ProductCsvColumn, string>;
    for (const column of PRODUCT_CSV_COLUMNS) values[column] = (row.cells[indexes[column]] ?? "").trim();
    records.push({ line: row.line, values });
  }
  return { records, errors: [] };
}

export function countDataLines(text: string) {
  const mapped = mapProductCsv(text);
  if (mapped.errors.length) return null;
  return mapped.records.length;
}
