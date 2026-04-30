import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const configuredBase = env.VITE_APP_BASE || "/";
  const normalizedBase = configuredBase.endsWith("/")
    ? configuredBase
    : `${configuredBase}/`;

  return {
    base: command === "build" ? normalizedBase : "/",
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              if (id.includes("react-quill-new")) return "vendor-quill";
              if (id.includes("recharts") || id.includes("d3")) return "vendor-charts";
              if (id.includes("lucide-react")) return "vendor-icons";
              if (id.includes("framer-motion")) return "vendor-motion";
              return "vendor";
            }
          },
        },
      },
    },
  };
});
