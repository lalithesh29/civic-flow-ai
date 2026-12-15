import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          const nid = id.replace(/\\/g, '/');
          if (nid.includes('/node_modules/three/')) {
            return 'three-vendor';
          }
          if (nid.includes('/node_modules/@react-three/') || nid.includes('/node_modules/three-stdlib/')) {
            return 'r3f-drei';
          }
          if (nid.includes('/node_modules/framer-motion/') || nid.includes('/node_modules/motion')) {
            return 'motion';
          }
          if (nid.includes('/node_modules/react-dom/') || nid.includes('/node_modules/react-router') || nid.includes('/node_modules/react/')) {
            return 'react-vendor';
          }
        },
      },
    },
  },
})
