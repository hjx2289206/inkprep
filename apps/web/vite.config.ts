import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5191,
    strictPort: true,
    fs: {
      allow: ["./", "../../packages/contracts/", "../../node_modules/"].map(
        (path) => fileURLToPath(new URL(path, import.meta.url)),
      ),
    },
    proxy: { "/api": "http://127.0.0.1:3418" },
  },
});
