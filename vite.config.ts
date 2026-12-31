import { defineConfig } from "vite";

import { fontLicenses, signPaths } from "./build/fonts.ts";

export default defineConfig(({ isPreview }) => ({
  plugins: [fontLicenses()],
  define: isPreview ? {} : { SIGN_PATHS: JSON.stringify(signPaths()) },
  base: "./",
  server: { port: 3000, strictPort: true },
  build: {
    target: "es2020",
    license: { fileName: "LICENSES.md" },
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "content", test: /[/\\]src[/\\]content[/\\]/ },
            { name: "translations", test: /[/\\]src[/\\]i18n[/\\]/ },
          ],
        },
      },
    },
  },
}));
