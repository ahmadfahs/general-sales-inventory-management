import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react' // keep whatever your file already imports here
import tailwindcss from '@tailwindcss/vite' // new: the Tailwind plugin

export default defineConfig({
  // Tailwind must be listed as a plugin so Vite can generate the CSS classes.
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.tsx'],
    restoreMocks: true,
  },
  server: {
    // Fixed port. Laravel Sanctum trusts one exact frontend address,
    // so Vite must fail loudly instead of silently moving to 5174.
    port: 5173,
    strictPort: true,
    proxy: {
      // The browser calls /api and /sanctum on the Vite server,
      // and Vite forwards them to Laravel (php artisan serve).
      // 127.0.0.1 is used instead of "localhost" because on Windows
      // Node can resolve "localhost" to IPv6 and miss Laravel.
      '/api': 'http://127.0.0.1:8000',
      '/sanctum': 'http://127.0.0.1:8000',
    },
  },
})
