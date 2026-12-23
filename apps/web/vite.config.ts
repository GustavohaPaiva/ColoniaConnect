import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const basePublicacao = "/";

function paginaNaoEncontrada(): Plugin {
  return {
    name: "pagina-nao-encontrada",
    apply: "build",
    closeBundle() {
      const dist = fileURLToPath(new URL("./dist/", import.meta.url));
      copyFileSync(join(dist, "index.html"), join(dist, "404.html"));
      writeFileSync(join(dist, ".nojekyll"), "");
    },
  };
}

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const { PORT } = loadEnv(mode, root, "PORT");
  return {
    base: mode === "production" ? basePublicacao : "/",
    plugins: [react(), tailwindcss(), paginaNaoEncontrada()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src/", import.meta.url)) },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": `http://127.0.0.1:${process.env.LOCAL_API_PORT || PORT || 3001}`,
      },
    },
  };
});
