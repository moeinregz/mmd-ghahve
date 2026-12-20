/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    cpus: 2,
    serverComponentsExternalPackages: ["sharp"],
    serverActions: { bodySizeLimit: "6mb" },
  },
};
module.exports = nextConfig;
