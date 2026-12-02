"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, type Column } from "@/components/ui/table";
import { ApiError, importProducts, type ProductImportResult } from "@/lib/api";
import { inspectProductCsv } from "@/lib/cadastros";
import { IMPORT_MAX_BYTES, PRODUCT_CSV_TEMPLATE, type ProductCsvRecord } from "@/lib/csv";

type PreviewRow = ProductCsvRecord & { id: string };

export function ImportPanel({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [records, setRecords] = useState<PreviewRow[]>([]);
  const [result, setResult] = useState<ProductImportResult | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState<"preview" | "confirm" | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const errorsByLine = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const issue of result?.errors ?? []) {
      const text = issue.field ? `${issue.field}: ${issue.message}` : issue.message;
      map.set(issue.line, [...(map.get(issue.line) ?? []), text]);
    }
    return map;
  }, [result]);

  function downloadTemplate() {
    const blob = new Blob([PRODUCT_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-produtos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function preview(selected: File) {
    setClientError(null);
    setResult(null);
    setConfirmed(false);
    setRecords([]);
    if (selected.size > IMPORT_MAX_BYTES) {
      setClientError("O arquivo passa de 2 MB.");
      return;
    }
    const text = await selected.text();
    const inspected = inspectProductCsv(text, selected.size);
    if (inspected.errors.length) {
      setClientError(inspected.errors.map((issue) => issue.message).join(" "));
      return;
    }
    setFile(selected);
    setRecords((inspected.records ?? []).map((record) => ({ ...record, id: String(record.line) })));
    setPending("preview");
    try {
      setResult(await importProducts(selected, true));
    } catch (caught) {
      setClientError(caught instanceof ApiError ? caught.message : "Não foi possível validar o arquivo.");
    } finally {
      setPending(null);
    }
  }

  async function confirm() {
    if (!file || !result || result.validLines === 0) return;
    setPending("confirm");
    setClientError(null);
    try {
      const response = await importProducts(file, false);
      setResult(response);
      setConfirmed(true);
      onImported();
    } catch (caught) {
      setClientError(caught instanceof ApiError ? caught.message : "Não foi possível importar o arquivo.");
    } finally {
      setPending(null);
    }
  }

  const columns: Column<PreviewRow>[] = [
    { key: "line", header: "Linha", cell: (row) => row.line },
    { key: "nome", header: "Nome", cell: (row) => row.values.nome || "—" },
    { key: "codigo", header: "Código", cell: (row) => row.values.codigo || "—" },
    { key: "preco", header: "Preço", cell: (row) => row.values.preco || "—" },
    {
      key: "status",
      header: "Situação",
      cell: (row) => (errorsByLine.has(row.line) ? "Inválida" : result ? "Válida" : "…"),
    },
    {
      key: "errors",
      header: "Erros",
      cell: (row) => {
        const issues = errorsByLine.get(row.line);
        if (!issues?.length) return "—";
        return (
          <ul className="grid gap-1 text-left text-danger">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        );
      },
    },
  ];

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Importar produtos</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            CSV em UTF-8, com ou sem BOM, separado por ponto e vírgula ou vírgula. Preço com vírgula ou ponto. Até 2 MB e 5.000 linhas.
            Se o código já existir, a linha atualiza o produto.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={downloadTemplate}>
            Baixar modelo
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Voltar
          </Button>
        </div>
      </div>

      <form className="grid gap-4 rounded-2xl border border-border bg-surface p-4 shadow-card" onSubmit={(event) => event.preventDefault()}>
        <Input
          label="Arquivo CSV"
          type="file"
          accept=".csv,text/csv"
          hint="A pré-validação local confere o tamanho, o número de linhas e o cabeçalho antes de enviar."
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void preview(selected);
          }}
        />
        {clientError ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {clientError}
          </p>
        ) : null}
        {pending === "preview" ? (
          <p role="status" className="text-sm text-muted">
            Validando o arquivo…
          </p>
        ) : null}
      </form>

      {result ? (
        <div className="grid gap-2 rounded-2xl border border-border bg-surface p-4 text-sm" role="status">
          <p>
            {confirmed ? "Importação concluída." : "Prévia da validação."} {result.totalLines} linhas, {result.validLines} válidas,{" "}
            {result.invalidLines} inválidas.
          </p>
          <p>
            {confirmed ? "Criados" : "Seriam criados"}: {result.created}. {confirmed ? "Atualizados" : "Seriam atualizados"}: {result.updated}.
          </p>
        </div>
      ) : null}

      {records.length > 0 ? (
        <Table columns={columns} data={records.slice(0, 100)} rowKey={(row) => row.id} caption="Prévia da importação de produtos" empty="Nenhuma linha no arquivo." />
      ) : null}
      {records.length > 100 ? <p className="text-sm text-muted">Mostrando 100 de {records.length} linhas. A confirmação vale para todas as linhas válidas.</p> : null}

      {result && !confirmed ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={result.validLines === 0} loading={pending === "confirm"} onClick={() => void confirm()}>
            Importar {result.validLines} linhas válidas
          </Button>
        </div>
      ) : null}
    </section>
  );
}
