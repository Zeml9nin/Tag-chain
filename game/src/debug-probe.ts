import * as T from 'three'
import { endRun, fromBlob, imageTexture, newRun } from './skins/kit'

/**
 * Upload an image (bytes and MIME type) as a colour and as a data texture through the old image path and the
 * ImageBitmap path of skins/kit.ts, draw each texel by texel into a render target of the image's size with a plain
 * shader, and read the bytes back (rows bottom first, as WebGL reads them). Own renderer, disposed at the end; never
 * part of the game's frames. Loaded only when the capture tool calls it (debug.ts); its textures have their own
 * owner (`newRun`), never the live run's cache, and are ended with it.
 */
export async function pixelProbe(bytes: number[], type: string) {
  const file = new Blob([new Uint8Array(bytes)], { type })
  const renderer = new T.WebGLRenderer({ antialias: false })
  const camera = new T.Camera()
  const geometry = new T.PlaneGeometry(2, 2)
  const owner = newRun()
  const out: Record<string, { width: number; height: number; flipY: boolean; closed: boolean; rgba: number[] }> = {}
  try {
    for (const color of [true, false])
      for (const path of ['image', 'bitmap'] as const) {
        const t = path === 'image' ? await imageTexture(file, color) : await fromBlob(file, color, false, owner)
        t.minFilter = t.magFilter = T.NearestFilter
        t.generateMipmaps = false
        const { width, height } = t.image as { width: number; height: number }
        const target = new T.WebGLRenderTarget(width, height, { depthBuffer: false })
        const material = new T.RawShaderMaterial({
          glslVersion: T.GLSL3,
          uniforms: { map: { value: t } },
          vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: 'precision highp float; uniform sampler2D map; in vec2 vUv; out vec4 colour; void main() { colour = texture(map, vUv); }',
        })
        renderer.setRenderTarget(target)
        renderer.render(new T.Mesh(geometry, material), camera)
        const rgba = new Uint8Array(width * height * 4)
        renderer.readRenderTargetPixels(target, 0, 0, width, height, rgba)
        renderer.setRenderTarget(null)
        const image = t.image as { complete?: boolean; close?: unknown }
        out[(color ? 'colour' : 'data') + '-' + path] = { width, height, flipY: t.flipY, closed: image.complete === false && !image.close, rgba: [...rgba] }
        material.dispose()
        target.dispose()
        t.dispose()
      }
  } finally {
    endRun(owner)
    geometry.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return out
}
