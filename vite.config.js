import { readFileSync } from 'node:fs'

// Use the same release numbers as the Mac launcher's About panel.
const plist = readFileSync(new URL('./mac/Info.plist', import.meta.url), 'utf8')
function releaseNumber(key) {
  const value = plist.match(new RegExp(`<key>${key}</key>\\s*<string>([0-9.]+)</string>`))?.[1]
  if (!value) throw new Error(`Missing ${key} in mac/Info.plist`)
  return value
}

export default {
  define: {
    __SCOPE_RELEASE__: JSON.stringify({
      version: releaseNumber('CFBundleShortVersionString'),
      build: releaseNumber('CFBundleVersion'),
    }),
  },
  worker: { format: 'es' },
  optimizeDeps: { include: ['vosk-browser'] },
  build: { outDir: 'dist/ui', chunkSizeWarningLimit: 1000 },
}
