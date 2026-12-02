"use client";

import type { UseFormReturn } from "react-hook-form";
import { DocumentField, PhoneField } from "@/components/cadastros/contact-fields";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import {
  createSupplier,
  getSupplier,
  listSuppliers,
  setSupplierStatus,
  updateSupplier,
  type Supplier,
} from "@/lib/api";
import { maskDocument, maskPhone, onlyDigits } from "@/lib/br";
import { supplierSchema, type SupplierFormValues } from "@/lib/cadastros";

const emptySupplier: SupplierFormValues = { name: "", document: "", phone: "", email: "" };

function toSupplierForm(row: Supplier): SupplierFormValues {
  return {
    name: row.name,
    document: row.document ? maskDocument(row.document) : "",
    phone: row.phone ? maskPhone(row.phone) : "",
    email: row.email ?? "",
  };
}

function SupplierFields(form: UseFormReturn<SupplierFormValues>) {
  return (
    <>
      <Input label="Nome" error={form.formState.errors.name?.message} {...form.register("name")} />
      <DocumentField form={form} name="document" />
      <PhoneField form={form} name="phone" />
      <Input label="E-mail" type="email" hint="Opcional." error={form.formState.errors.email?.message} {...form.register("email")} />
    </>
  );
}

export function SuppliersScreen() {
  return (
    <EntityScreen
      title="Fornecedores"
      description="Quem vende insumos para a empresa. Só administração e gerência acessam este cadastro."
      writePermission="fornecedores:gerenciar"
      load={listSuppliers}
      get={getSupplier}
      create={createSupplier}
      update={updateSupplier}
      setStatus={setSupplierStatus}
      defaultSort="name"
      searchPlaceholder="Nome, documento ou e-mail"
      empty="Nenhum fornecedor encontrado com esses filtros."
      caption="Fornecedores da empresa"
      loadingLabel="Carregando fornecedores…"
      createLabel="Novo fornecedor"
      editTitle="Editar fornecedor"
      columns={[
        { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
        { key: "document", header: "Documento", cell: (row) => (row.document ? maskDocument(row.document) : "—") },
        { key: "phone", header: "Telefone", cell: (row) => (row.phone ? maskPhone(row.phone) : "—") },
        { key: "email", header: "E-mail", cell: (row) => row.email || "—" },
        activeColumn(),
      ]}
      schema={supplierSchema}
      emptyValues={emptySupplier}
      toForm={toSupplierForm}
      toPayload={(values) => ({
        name: values.name.trim(),
        document: values.document ? onlyDigits(values.document) : null,
        phone: values.phone ? onlyDigits(values.phone) : null,
        email: values.email.trim() || null,
      })}
      renderFields={SupplierFields}
    />
  );
}
