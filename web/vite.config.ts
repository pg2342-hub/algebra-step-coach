import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The built page in docs/ is what GitHub Pages serves.
export default defineConfig({ base: "./", plugins: [react()], build: { outDir: "../docs", emptyOutDir: true, assetsInlineLimit: 0 }, publicDir: "public" });
