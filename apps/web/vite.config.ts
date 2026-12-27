import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5191,
    strictPort: true,
    fs: { allow: ["apps/web", "packages/contracts", "node_modules"] },
    proxy: { "/api": "http://127.0.0.1:3418" },
  },
});
