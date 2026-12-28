/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  trailingSlash: true,
  images: {
    loader: 'custom',
    loaderFile: './src/lib/imageLoader.ts',
  },
  async redirects() {
    return [
      // Apadrinamientos retirados (dic. 2026). Temporales (307) por si vuelven las campañas.
      { source: '/:lang/apadrina-:animal(gallina|oveja)', destination: '/:lang/colabora/', permanent: false },
      { source: '/:lang/campanas/apadrina-:animal(gallina|oveja)', destination: '/:lang/colabora/', permanent: false },
      // Enlace antiguo en contenido FR (auditoría SEO: 404)
      { source: '/fr/collaborez', destination: '/fr/colabora/', permanent: true },
      { source: '/fr/collaborez/', destination: '/fr/colabora/', permanent: true },
    ];
  },
  async rewrites() {
    const backendUrl = process.env.API_INTERNAL_URL
      || process.env.NEXT_PUBLIC_API_URL
      || 'http://localhost:3001';
    return [
      // llms.txt se genera en el backend (lib/llmsTxt.ts)
      { source: '/llms.txt', destination: `${backendUrl}/api/llms.txt` },
      {
        source: '/uploads/:path*',
        destination: `${backendUrl}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
