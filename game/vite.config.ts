import { defineConfig } from 'vite'
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
/** GitHub Pages serves the site below /Tag-chain/. Set BASE (for example BASE=./ or BASE=/) to host it elsewhere. */
export default defineConfig({
  base: env.BASE ?? '/Tag-chain/',
  build: { manifest: true, assetsInlineLimit: 0 },
})
