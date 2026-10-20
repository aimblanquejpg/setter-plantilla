import type { Metadata } from "next";
import { CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  title: `Prueba el setter IA · ${CONFIG.demo.negocio}`,
  description: "Habla en directo con el setter de IA que contesta los DMs de Instagram de entrenadores online.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
