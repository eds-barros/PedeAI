import type { Metadata } from "next";
import { PaymentsScreen } from "@/components/cadastros/payments-screen";

export const metadata: Metadata = { title: "Formas de pagamento" };

export default function PaymentsPage() {
  return <PaymentsScreen />;
}
