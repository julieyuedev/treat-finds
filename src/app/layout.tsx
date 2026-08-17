import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Treats Radar",
  description: "Treat & bakery discovery engine for @jellieglass content.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/arbutus-slab-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <div className="tkt-wip" aria-label="work in progress notice">
          work in progress · mistakes are expected
        </div>
        {children}
      </body>
    </html>
  );
}
