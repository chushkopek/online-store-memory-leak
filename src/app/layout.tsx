import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Embercraft Pepper Roasters",
  description: "Premium pepper roasting trays and grill-ready bundles.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
