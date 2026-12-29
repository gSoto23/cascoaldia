import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Inlined files would need `data:` in the security policy.
  build: { assetsInlineLimit: 0 },
});
