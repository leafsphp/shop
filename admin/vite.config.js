import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The admin ships pre-built inside the package: one script, one stylesheet,
// fixed names, so the PHP side can serve them without a manifest. The one
// exception is the barcode reader, a separate file the till loads by itself
// when a browser has no reader built in. Its name carries a hash, because it
// is fetched without the version query the main script gets.
export default defineConfig({
    // relative, so the reader loads from wherever the admin is mounted
    base: './',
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
                chunkFileNames: 'scanner-[hash].js',
            },
        },
    },
});
