"use client";

import type { UseFormReturn } from "react-hook-form";
import { activeColumn, EntityScreen } from "@/components/registry/entity-screen";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createPaymentMethod,
  getPaymentMethod,
  listPaymentMethods,
  setPaymentMethodStatus,
  updatePaymentMethod,
  type PaymentMethod,
} from "@/lib/api";
import { PAYMENT_LABEL, PAYMENT_TYPES, paymentMethodSchema, type PaymentFormValues, type PaymentType } from "@/lib/cadastros";

const emptyPayment: PaymentFormValues = { name: "", type: "PIX" };

function toPaymentForm(row: PaymentMethod): PaymentFormValues {
  return { name: row.name, type: row.type };
}

function PaymentFields({ register, formState }: UseFormReturn<PaymentFormValues>) {
  return (
    <>
      <Input label="Nome" error={formState.errors.name?.message} {...register("name")} />
      <Select label="Tipo" error={formState.errors.type?.message} {...register("type")}>
        {PAYMENT_TYPES.map((type) => (
          <option key={type} value={type}>
            {PAYMENT_LABEL[type]}
          </option>
        ))}
      </Select>
    </>
  );
}

export function PaymentsScreen() {
  return (
    <EntityScreen
      title="Formas de pagamento"
      description="Meios aceitos no caixa. Caixa consulta; administração e gerência cadastram."
      writePermission="pagamentos:gerenciar"
      load={listPaymentMethods}
      get={getPaymentMethod}
      create={createPaymentMethod}
      update={updatePaymentMethod}
      setStatus={setPaymentMethodStatus}
      defaultSort="name"
      searchPlaceholder="Nome da forma"
      empty="Nenhuma forma de pagamento encontrada com esses filtros."
      caption="Formas de pagamento da empresa"
      loadingLabel="Carregando formas de pagamento…"
      createLabel="Nova forma"
      editTitle="Editar forma de pagamento"
      columns={[
        { key: "name", header: "Nome", sortKey: "name", cell: (row) => row.name },
        { key: "type", header: "Tipo", sortKey: "type", cell: (row) => PAYMENT_LABEL[row.type as PaymentType] ?? row.type },
        activeColumn(),
      ]}
      schema={paymentMethodSchema}
      emptyValues={emptyPayment}
      toForm={toPaymentForm}
      toPayload={(values) => ({ name: values.name.trim(), type: values.type })}
      renderFields={PaymentFields}
    />
  );
}
