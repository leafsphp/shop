import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The admin ships pre-built inside the package: one script, one stylesheet,
// fixed names, so the PHP side can serve them without a manifest.
export default defineConfig({
    plugins: [react(), tailwindcss()],
    build: {
        outDir: '../dist',
        emptyOutDir: true,
        cssCodeSplit: false,
        rollupOptions: {
            input: 'src/main.jsx',
            output: {
                entryFileNames: 'admin.js',
                assetFileNames: 'admin.[ext]',
                inlineDynamicImports: true,
            },
        },
    },
});
