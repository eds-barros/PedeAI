import type { Metadata } from "next";
import { CustomersScreen } from "@/components/cadastros/customers-screen";

export const metadata: Metadata = { title: "Clientes" };

export default function CustomersPage() {
  return <CustomersScreen />;
}
