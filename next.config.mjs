/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // The printer page moved to a name that reads on camera and in a URL
      // bar; anything already pointing at /spin follows.
      { source: "/spin", destination: "/treats-printer", permanent: true },
      // Source management moved into Backstage.
      { source: "/sources", destination: "/admin", permanent: false },
      // Renamed treat-radar -> treats-radar (2026-08-15); old links follow.
      {
        source: "/:path*",
        has: [{ type: "host", value: "treat-radar.treatswithjellie.com" }],
        destination: "https://treats-radar.treatswithjellie.com/:path*",
        permanent: true,
      },
    ];
  },
  images: {
    // Treat product photos are hot-linked from source sites / IG CDNs.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
