import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Plugin } from "vite"

/**
 * Content-Security-Policy for production builds (the dev server needs inline scripts, so it has none). It is a meta
 * tag because the API origin comes from VITE_SHARE_API_URL; frame-ancestors and other headers are in vercel.json.
 */
const contentSecurityPolicy = (apiUrl: string): Plugin => ({
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => {
    const api = /^https?:\/\//i.test(apiUrl) ? new URL(apiUrl).origin : ""
    const policy = [
      "default-src 'self'",
      "script-src 'self' https://accounts.google.com/gsi/client",
      // CodeMirror, Radix and Google's button inject styles at runtime.
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:", // Markdown documents may show remote images
      ["connect-src 'self' https://accounts.google.com/gsi/", api, api.replace(/^http/, "ws")].filter(Boolean).join(" "),
      "frame-src https://accounts.google.com/gsi/",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join("; ")
    return [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }]
  },
})

export default defineConfig(({ mode }) => ({
  plugins: [react(), contentSecurityPolicy(loadEnv(mode, __dirname).VITE_SHARE_API_URL ?? "")],
  server: {
    proxy: {
      "/api": {
        target: process.env.SHARE_API_PROXY_TARGET || "http://127.0.0.1:3001",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}))
