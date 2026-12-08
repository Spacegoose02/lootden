import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { brandPlugin } from "./brand";
import { precompressPlugin } from "./precompress";

// In development the UI runs on :5173 and forwards API calls to the server on :8080.
export default defineConfig({
  plugins: [react(), brandPlugin(), precompressPlugin()],
  server: { proxy: { "/api": process.env.GM_DEV_API || "http://localhost:8080" } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // React and the router change far less often than LootDen, so browsers keep them across updates.
        manualChunks: (id) => (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id) ? "vendor" : undefined),
      },
    },
  },
});
