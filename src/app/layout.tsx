import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HouseCraft Studio — Architectural 2D CAD",
  description:
    "Precision browser-based architectural design and 2D CAD studio.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-cad-bg text-cad-text antialiased selection:bg-sky-500/30">
        {children}
      </body>
    </html>
  );
}
