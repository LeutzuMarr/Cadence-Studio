import { defineConfig } from "vite";
export default defineConfig({
  optimizeDeps: {
    include: [
      "@tensorflow/tfjs-backend-cpu",
      "@tensorflow/tfjs-core",
      "@tensorflow/tfjs-layers",
      "@tensorflow/tfjs-backend-wasm",
    ],
  },
  build: {
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      onwarn(warning, log) {
        if (
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.message.includes("use client")
        )
          return;
        log(warning);
      },
    },
  },
});
