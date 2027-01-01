import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    assetsInlineLimit: 0, // CSPでdata: URLを許可しないため
    rolldownOptions: { input: ["index.html", "login.html", "forbidden.html"] },
  },
});
