import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: "Sela Barbershop", template: "%s · Sela" },
  description: "Potong rambut, tanpa nunggu di tempat. Ambil nomor dari HP dan pantau giliranmu.",
};

export const viewport: Viewport = { themeColor: "#00664b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${archivo.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
