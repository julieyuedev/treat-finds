import type { Metadata } from "next";
import { Arbutus_Slab } from "next/font/google";
import "./globals.css";

// Arbutus Slab ships a single weight (400) and no italic. It was declared in
// the Tailwind slab stack but never actually loaded, so visitors fell through
// to Rockwell, Georgia, or a generic serif depending on their machine.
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
