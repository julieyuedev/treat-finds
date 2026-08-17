import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Treats Radar",
  description: "Treat & bakery discovery engine for @jellieglass content.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* FILMING: temporarily hidden. Restore when done shooting.
        <div className="tkt-wip" aria-label="work in progress notice">
          work in progress · mistakes are expected
        </div>
        */}
        {children}
      </body>
    </html>
  );
}
