import type { Metadata } from "next";
import { SuppliersScreen } from "@/components/cadastros/suppliers-screen";

export const metadata: Metadata = { title: "Fornecedores" };

export default function SuppliersPage() {
  return <SuppliersScreen />;
}
