/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Treat product photos are hot-linked from source sites / IG CDNs.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
