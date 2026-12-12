/** @type {import('next').NextConfig} */
const nextConfig = {
  // konva's Node build optionally requires the native "canvas" package; we only run it in the browser.
  webpack: (config) => {
    config.externals = [...(config.externals || []), { canvas: 'commonjs canvas' }];
    return config;
  },
  turbopack: { resolveAlias: { canvas: './src/lib/empty.ts' } },
};
export default nextConfig;
