import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // MSW 3 exporta `msw/browser` com condição `node: null`. O build do
  // Turbopack também empacota o client component no servidor e precisa do arquivo real.
  // O caminho é relativo a `apps/web`. Um absoluto (`path.join`) vira `C:\...` no
  // Windows, e o Turbopack recusa com "windows imports are not implemented yet".
  // No pnpm, `node_modules/msw` é um symlink; o arquivo do export `./browser` é
  // `lib/browser/index.js`.
  turbopack: {
    resolveAlias: {
      "msw/browser": "./node_modules/msw/lib/browser/index.js",
    },
  },
};

export default nextConfig;
