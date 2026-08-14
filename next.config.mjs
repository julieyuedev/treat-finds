/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    // Source management moved into Backstage.
    return [{ source: "/sources", destination: "/admin", permanent: false }];
  },
  images: {
    // Treat product photos are hot-linked from source sites / IG CDNs.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
