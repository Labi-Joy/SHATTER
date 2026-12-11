import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { forward } from './server/pimlico.ts'

/** COOP/COEP let Zama's FHE WebAssembly run multithreaded in the browser. */
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

/** Dev stand-in for the Netlify function at netlify/functions/pimlico.ts. */
function pimlico(key?: string): Plugin {
  return {
    name: 'pimlico-proxy',
    configureServer(server) {
      server.middlewares.use('/api/pimlico', async (req, res) => {
        let raw = ''
        for await (const chunk of req) raw += chunk
        let body: unknown
        try {
          body = JSON.parse(raw)
        } catch {
          res.statusCode = 400
          return res.end()
        }
        const out = await forward(body, key, new URL(req.url ?? '', 'http://x').searchParams.get('chain') ?? undefined)
        res.statusCode = out.status
        res.setHeader('content-type', 'application/json')
        res.end(await out.text())
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), pimlico(loadEnv(mode, process.cwd(), '').PIMLICO_API_KEY)],
  // The SDK starts its encryption worker relative to its own file; pre-bundling would move it away.
  optimizeDeps: { exclude: ['@zama-fhe/sdk'] },
  worker: { format: 'es' },
  server: { port: 5181, headers: isolation },
  preview: { headers: isolation },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('@react-three')) return 'r3f'
          if (id.includes('@zama-fhe') || id.includes('permissionless') || id.includes('node_modules/viem')) return 'chain'
        },
      },
    },
  },
}))
