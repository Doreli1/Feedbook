import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Without an explicit host, Vite binds to whatever "localhost" resolves
  // to on this machine — Windows has been resolving that to the IPv6
  // loopback (::1) only, so a browser/tool that tries the IPv4 127.0.0.1
  // address gets a flat connection refusal instead of the page (2026-12-20,
  // real report — "Admin doesn't load"). host: true binds every interface
  // (0.0.0.0 and ::), so either address works regardless of resolution
  // order.
  server: {
    host: true,
  },
})
