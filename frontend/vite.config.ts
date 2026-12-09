import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Locally, /api goes to the FastAPI dev server. In production, Vercel
// forwards /api to Render (see vercel.json), so the browser only ever talks
// to one origin: no CORS, and the session cookie is first-party.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
