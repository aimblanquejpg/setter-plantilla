import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  title: CONFIG.nombrePanel,
  description: "Embudo de leads de tus setters de IA en tiempo real",
};

export const viewport: Viewport = { themeColor: "#0f1117", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
