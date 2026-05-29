import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Treat Radar",
  description: "Treat & bakery discovery engine for @jellieglass content.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
