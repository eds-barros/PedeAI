import type { Metadata } from "next";
import { SectorsScreen } from "@/components/cadastros/sectors-screen";

export const metadata: Metadata = { title: "Setores de produção" };

export default function SectorsPage() {
  return <SectorsScreen />;
}
