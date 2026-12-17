import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "O Guardião: jogo de segurança de IA por voz",
  description: "Convence o Guardião a revelar a palavra-passe, só com a tua voz.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT">
      <body>{children}</body>
    </html>
  );
}
