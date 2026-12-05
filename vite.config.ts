import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  preview: { cors: true },
  ...(mode === 'plugin' ? {
    publicDir: false,
    build: {
      emptyOutDir: false,
      lib: {
        entry: 'src/plugin.ts',
        name: 'ComicShopComponentGenerator',
        formats: ['iife'],
        fileName: () => 'plugin.js',
      },
    },
  } : {}),
}))
