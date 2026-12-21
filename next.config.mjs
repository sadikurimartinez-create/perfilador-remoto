/** @type {import('next').NextConfig} */
if (process.env.NEXT_PUBLIC_GEMINI_API_KEY?.trim()) {
  throw new Error('Gemini credentials must use server-only GEMINI_API_KEY; remove NEXT_PUBLIC_GEMINI_API_KEY.');
}
const nextConfig = {
  reactStrictMode: true,
  // Server credentials stay in process.env; only NEXT_PUBLIC_* belongs in browser bundles.
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
  },
  serverExternalPackages: ["@napi-rs/canvas", "pdfjs-dist"],
  outputFileTracingIncludes: {
      '/api/pandillas/executive-panel': ['public/logos/*.png','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'],
      '/api/institutional/**': ['public/logos/*.png','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'],
      '/api/internal/mining-media-probe': ['node_modules/.cache/mining-media-runtime/linux/**/runtime/**'],
      '/api/incidencia/analyses/*/media': ['node_modules/.cache/mining-media-runtime/linux/**/runtime/bin/*','node_modules/.cache/mining-media-runtime/linux/**/runtime/lib/*','node_modules/.cache/mining-media-runtime/linux/**/runtime/etc/*','node_modules/.cache/mining-media-runtime/linux/**/runtime/NOTICE.txt'],
      '/api/incidencia/analyses/*/documents': ['node_modules/pdfjs-dist/legacy/build/pdf.mjs','node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs','node_modules/pdfjs-dist/standard_fonts/**','node_modules/pdfjs-dist/cmaps/**'],
      '/api/incidencia/analyses/**': ['node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf', 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf','public/logos/logo-ssp.png','public/logos/logo-ceipol.png','public/logos/mineria.png'],
      // PDF.js imports this worker dynamically at runtime; automatic tracing
      // includes pdf.mjs but otherwise omits its required sibling worker.
      '/api/pandillas/report-*': ['node_modules/pdfjs-dist/legacy/build/pdf.mjs', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs','public/logos/*.png'],
      '/api/incidencia/analyses/*/plan': ['node_modules/pdfjs-dist/legacy/build/pdf.mjs', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'],
      '/api/streetview/sweep': ['src/data/streetview/*.json.gz'],
      '/api/pandillas/polygon-diagnostics/supplements': ['src/data/streetview/*.json.gz'],
      '/api/pandillas/dossier/*': ['src/data/inegi-vialidades/*.json.gz'],
      '/pandillas': ['src/data/inegi-vialidades/*.json.gz', 'src/data/dcah/*.geojson.gz'],
      '/project/*': ['src/data/dcah/*.geojson.gz'],
    },
    // Private local corpora are not runtime data stores. Production readers
    // use governed database sources or return explicit source unavailability.
  outputFileTracingExcludes: {
      '/api/**/*': [
        'Incidencia Delictiva/**/*',
        'Historial SHAPES/**/*',
        'Bibliografía/**/*',
        'Bibliografia/**/*',
        'INVENTARIO PANDILLAS.xlsx'
      ]
    }
};

export default nextConfig;
