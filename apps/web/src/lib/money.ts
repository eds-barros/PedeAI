/** Dinheiro em string decimal ("39.90"). Sem float. */

const MONEY = /^(\d{1,8})\.(\d{2})$/;

export function parseMoney(input: string): string | null {
  const raw = input.trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!raw || !/^[\d.,]+$/.test(raw)) return null;

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let decimalSep: "," | "." | null = null;
  if (lastComma >= 0 && lastDot >= 0) decimalSep = lastComma > lastDot ? "," : ".";
  else if (lastComma >= 0) decimalSep = ",";
  else if (lastDot >= 0) decimalSep = ".";

  let whole = raw;
  let frac = "00";
  if (decimalSep) {
    const index = decimalSep === "," ? lastComma : lastDot;
    const thousands = decimalSep === "," ? "." : ",";
    whole = raw.slice(0, index);
    frac = raw.slice(index + 1);
    if (frac.length === 0 || frac.length > 2 || !/^\d+$/.test(frac)) return null;
    if (!validThousands(whole, thousands)) return null;
    whole = whole.split(thousands).join("");
    frac = frac.padEnd(2, "0");
  } else if (!/^\d+$/.test(whole)) {
    return null;
  }

  if (!/^\d+$/.test(whole) || whole.length > 8) return null;
  const normalized = `${whole.replace(/^0+(?=\d)/, "") || "0"}.${frac}`;
  return MONEY.test(normalized) ? normalized : null;
}

function validThousands(whole: string, separator: string) {
  if (!whole.includes(separator)) return /^\d+$/.test(whole);
  const parts = whole.split(separator);
  if (parts.some((part) => part.length === 0)) return false;
  if (!/^\d{1,3}$/.test(parts[0] ?? "")) return false;
  return parts.slice(1).every((part) => /^\d{3}$/.test(part));
}

export function decimalToCents(value: string): bigint | null {
  const parsed = MONEY.exec(value);
  if (!parsed) return null;
  return BigInt(parsed[1] ?? "0") * 100n + BigInt(parsed[2] ?? "0");
}

export function centsToDecimal(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = absolute / 100n;
  const frac = (absolute % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

/** Máscara de digitação: os dígitos são centavos. "3990" vira "39,90". */
export function maskMoneyInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (!digits) return "";
  const padded = digits.padStart(3, "0");
  const frac = padded.slice(-2);
  const whole = padded.slice(0, -2).replace(/^0+(?=\d)/, "") || "0";
  return `${groupThousands(whole)},${frac}`;
}

export function decimalToMask(decimal: string) {
  const parsed = parseMoney(decimal);
  if (!parsed) return "";
  const [whole, frac] = parsed.split(".");
  return `${groupThousands(whole ?? "0")},${frac ?? "00"}`;
}

export function formatBrl(decimal: string) {
  const mask = decimalToMask(decimal);
  return mask ? `R$ ${mask}` : "—";
}

function groupThousands(whole: string) {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
