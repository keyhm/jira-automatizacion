import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const clientDir = fileURLToPath(new URL('.', import.meta.url))
const rootDir = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig(({ mode }) => {
  // Dominio de Jira para los enlaces "Abrir en Jira": VITE_JIRA_DOMAIN si está en
  // client/.env; si no, JIRA_DOMAIN del .env de la raíz. El prefijo limita qué se
  // carga: el token nunca llega al navegador.
  const own = loadEnv(mode, clientDir, 'VITE_JIRA_DOMAIN')
  const shared = loadEnv(mode, rootDir, 'JIRA_DOMAIN')
  const jiraDomain = (own.VITE_JIRA_DOMAIN || shared.JIRA_DOMAIN || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_JIRA_DOMAIN': JSON.stringify(jiraDomain),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:4000',
      },
    },
  }
})
