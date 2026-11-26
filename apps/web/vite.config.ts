import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Le port 5173 est celui autorisé par l'API (CORS_ORIGIN).
  server: { port: 5173, strictPort: true },
});
