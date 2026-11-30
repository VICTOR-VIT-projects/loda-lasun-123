// Static export: `npm run build` writes ./out, a folder of plain files that any static host can serve (the scan assets live in public/scenes).
const nextConfig = { reactStrictMode: false, transpilePackages: ['three'], output: 'export', basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '', images: { unoptimized: true } };
export default nextConfig;
