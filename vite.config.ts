import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import dts from 'vite-plugin-dts'

export default defineConfig(({ command }) => ({
  plugins:
    command === 'build'
      ? // processor 'ts': src/ has no SFCs — keeps the plugin off its Vue
        // processor, which it auto-selects after spotting demo/App.vue and
        // which needs the optional @vue/language-core peer.
        [dts({ processor: 'ts', include: ['src'], tsconfigPath: './tsconfig.json' })]
      : [],
  build: {
    sourcemap: true,
    minify: false,
    target: 'es2020',
    lib: {
      entry: {
        index: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
        core: fileURLToPath(new URL('./src/core/index.ts', import.meta.url)),
      },
      fileName: (format, name) => `${name}.${format === 'es' ? 'js' : 'cjs'}`,
      formats: ['es', 'cjs'],
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        chunkFileNames: 'chunks/[name]-[hash].[format].js',
      },
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
}))
