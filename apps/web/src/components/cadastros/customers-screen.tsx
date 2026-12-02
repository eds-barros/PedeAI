"use client";

import type { UseFormReturn } from "react-hook-form";
import { DocumentField, PhoneField } from "@/components/cadastros/contact-fields";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import { TextArea } from "@/components/ui/textarea";
import {
  createCustomer,
  getCustomer,
  listCustomers,
  setCustomerStatus,
  updateCustomer,
  type Customer,
} from "@/lib/api";
import { maskDocument, maskPhone, onlyDigits } from "@/lib/br";
import { customerSchema, type CustomerFormValues } from "@/lib/cadastros";

const emptyCustomer: CustomerFormValues = { name: "", phone: "", email: "", document: "", address: "" };

function toCustomerForm(row: Customer): CustomerFormValues {
  return {
    name: row.name,
    phone: row.phone ? maskPhone(row.phone) : "",
    email: row.email ?? "",
    document: row.document ? maskDocument(row.document) : "",
    address: row.address ?? "",
  };
}

function CustomerFields(form: UseFormReturn<CustomerFormValues>) {
  return (
    <>
      <Input label="Nome" error={form.formState.errors.name?.message} {...form.register("name")} />
      <DocumentField form={form} name="document" />
      <PhoneField form={form} name="phone" />
      <Input label="E-mail" type="email" hint="Opcional." error={form.formState.errors.email?.message} {...form.register("email")} />
      <TextArea label="Endereço" hint="Opcional." error={form.formState.errors.address?.message} {...form.register("address")} />
    </>
  );
}

export function CustomersScreen() {
  return (
    <EntityScreen
      title="Clientes"
      description="Pessoas atendidas pela casa. Caixa também cria e edita. CPF, CNPJ e telefone são validados."
      writePermission="clientes:gerenciar"
      load={listCustomers}
      get={getCustomer}
      create={createCustomer}
      update={updateCustomer}
      setStatus={setCustomerStatus}
      defaultSort="name"
      searchPlaceholder="Nome, documento, telefone ou e-mail"
      empty="Nenhum cliente encontrado com esses filtros."
      caption="Clientes da empresa"
      loadingLabel="Carregando clientes…"
      createLabel="Novo cliente"
      editTitle="Editar cliente"
      columns={[
        { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
        { key: "document", header: "Documento", cell: (row) => (row.document ? maskDocument(row.document) : "—") },
        { key: "phone", header: "Telefone", cell: (row) => (row.phone ? maskPhone(row.phone) : "—") },
        { key: "email", header: "E-mail", cell: (row) => row.email || "—" },
        activeColumn(),
      ]}
      schema={customerSchema}
      emptyValues={emptyCustomer}
      toForm={toCustomerForm}
      toPayload={(values) => ({
        name: values.name.trim(),
        phone: values.phone ? onlyDigits(values.phone) : null,
        email: values.email.trim() || null,
        document: values.document ? onlyDigits(values.document) : null,
        address: values.address.trim() || null,
      })}
      renderFields={CustomerFields}
    />
  );
}
