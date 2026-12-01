// สร้างไฟล์พรีวิวไฟล์เดียว: VITE_DEMO=1 npx vite build -c vite.preview.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ plugins: [react(), viteSingleFile()], build: { outDir: 'preview-dist' } });
