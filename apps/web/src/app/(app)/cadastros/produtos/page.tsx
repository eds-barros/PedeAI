import type { Metadata } from "next";
import { ProductsScreen } from "@/components/cadastros/products-screen";

export const metadata: Metadata = { title: "Produtos" };

export default function ProductsPage() {
  return <ProductsScreen />;
}
