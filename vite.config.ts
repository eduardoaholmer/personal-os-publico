import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const src = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig(({ mode }) => ({
  // A demonstração não lê o `.env.local`: nenhum endereço de verdade entra nela.
  ...(mode === 'demo'
    ? {
        envDir: false as const,
        define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://seu-projeto.supabase.co') },
      }
    : {}),
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: mode === 'demo',
      // O app avisa e a pessoa escolhe quando atualizar (src/main.tsx).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Personal OS',
        short_name: 'Personal OS',
        description: 'Tarefas, projetos e notas de todos os seus espaços num só lugar.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        // Mesmas cores de --bg em tokens.css (o manifest não lê CSS).
        background_color: '#060912',
        theme_color: '#060912',
        // "Compartilhar" do celular (Android; o iPhone não oferece isto a apps da web).
        share_target: {
          action: '/compartilhar',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Estrutura do app (HTML, JS, CSS, fontes e ícones) para abrir offline. Dados não:
        // ficam no IndexedDB pelo cache das consultas e pela fila de alterações.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // Avisos (push): código nosso dentro do service worker gerado.
        importScripts: ['/push-sw.js'],
        globIgnores: ['push-sw.js'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  // Porta fixa: é a que o Supabase Auth aceita como retorno do link mágico.
  server: { port: 5190, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // Bibliotecas em pedaços próprios: mudam pouco, então ficam em cache entre versões do app.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            {
              name: 'editor',
              test: /node_modules[\\/](@tiptap|prosemirror-[a-z-]+|marked|linkifyjs|orderedmap|rope-sequence|w3c-keyname|crelt)[\\/]/,
            },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  resolve: {
    alias: [
      ...(mode === 'demo' ? [{ find: /^@\/lib\/supabase$/, replacement: `${src}/demo/supabase.ts` }] : []),
      { find: '@', replacement: src },
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts'],
  },
}))
