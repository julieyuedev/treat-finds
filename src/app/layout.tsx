import type { Metadata } from "next";
import { Arbutus_Slab } from "next/font/google";
import "./globals.css";

// Self-hosted at build time so every device gets the real display face
// instead of falling back to Rockwell (Windows) or Georgia (iOS).
const arbutusSlab = Arbutus_Slab({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-slab",
});

export const metadata: Metadata = {
  title: "Treats Radar",
  description: "Treat & bakery discovery engine for @jellieglass content.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={arbutusSlab.variable}>
      <body>
        <div className="tkt-wip" aria-label="work in progress notice">
          work in progress · mistakes are expected
        </div>
        {children}
      </body>
    </html>
  );
}
