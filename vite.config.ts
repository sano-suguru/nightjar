import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 3000, strictPort: true },
  build: {
    target: "es2020",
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
});
