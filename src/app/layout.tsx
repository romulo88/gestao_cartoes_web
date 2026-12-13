import type { Metadata, Viewport } from "next";
import "./globals.css";
import { NOME_PRODUTO } from "@/lib/marca";

export const metadata: Metadata = {
  title: NOME_PRODUTO,
  description: "Orçamento da casa: contas, receitas, despesas e cartões de crédito num lugar só",
  appleWebApp: { title: NOME_PRODUTO, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  // Android: o teclado encolhe a área da página (o modal cabe acima dele, sem ficar por baixo).
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
