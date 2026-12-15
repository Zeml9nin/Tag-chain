import type { Plugin } from 'vite'
/** Writes the unhashed sw.js of the offline cache after the build (see offline-worker.mjs). */
export function offlineWorker(): Plugin
