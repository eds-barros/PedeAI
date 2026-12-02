import type { Metadata } from "next";
import { AreasScreen } from "@/components/cadastros/areas-screen";

export const metadata: Metadata = { title: "Áreas e mesas" };

export default function AreasPage() {
  return <AreasScreen />;
}
