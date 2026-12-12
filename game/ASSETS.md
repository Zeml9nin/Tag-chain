# Assets

Every image in the game is generated from code in this repository. No third-party image, model or font file is shipped.

- **Source:** `tools/paint/*.js` paints each texture on a canvas in headless Chromium from seeded noise and canvas drawing; `tools/make-assets.mjs` (`npm run assets`) encodes it with sharp.
- **Licence:** same as this repository (original work, no third-party rights).
- **Format:** each image ships as WebP; an AVIF copy ships beside it when AVIF measured smaller. The browser downloads one of them (AVIF if it can decode it). Sizes below are bytes in `src/skins/assets/`; the build adds hashes to the file names.
- **Geometry:** all meshes (street, buildings, props, obstacles, coins, characters) are built in code at runtime. No glTF is shipped, so meshopt does not apply.
- **KTX2:** not used. Measured: three's Basis transcoder is 245 KB (WASM) + 15 KB (JS) gzip, more than all nine images together as downloaded by an AVIF browser (230 KB) and two thirds of the WebP set (375 KB), before any KTX2 file is counted. Decode cost on a phone was not measured. (KTX2 would cut GPU memory, but the medium tier is at about 23 MB of the 64 MB budget.)
- **Runtime-only textures:** the characters' soft contact shadow (64x64 canvas gradient) and the 64 px environment map (prefiltered from a code-built sky gradient) are generated on the device and never downloaded.
- **Text on textures:** generic Ukrainian words only (shop signs КАВ’ЯРНЯ, КНИГАРНЯ, АПТЕКА, КВІТИ; plate "вул. Каштанова"), drawn with the system font (Inter or Arial) at build time. No brand names or logos.
- **Characters:** no real person's likeness. The chaser's uniform is a stylised four-colour pixel pattern. The small blue-yellow sleeve patch is kept as a stylised patch by owner decision (see `docs/concept.md`); there are no other flags or insignia on either character.

## Kyiv day photo theme

| File | Pixels | WebP | AVIF | Content |
|------|--------|------|------|---------|
| `asphalt` | 512 | 28 796 | 16 778 | Tiling asphalt, 4 m per tile: aggregate, tar patches, sealed cracks |
| `asphalt_n` | 256 | 34 280 | — | Normal map of the asphalt (normal map 1 of 2) |
| `paving` | 512 | 42 442 | 33 945 | Tiling granite slab paving, 2.4 m per tile |
| `paving_n` | 256 | 4 378 | — | Normal map of the paving (normal map 2 of 2) |
| `facades` | 1024 | 69 210 | 40 092 | Atlas: four facade styles (cornice, upper floor, shop ground floor), brick and plaster side walls |
| `props` | 1024 | 79 808 | 52 785 | Atlas: chestnut foliage card, bark, painted metal, barrier and gantry panels, block hoarding, road paint, kerb granite, tree grate, lamp glass, street plate |
| `skyline` | 1024 | 68 446 | 17 336 | Matte paintings: far, middle and near city layers and a cloud strip |

## Characters

| File | Pixels | WebP | AVIF | Content |
|------|--------|------|------|---------|
| `runner` | 512 | 29 866 | 14 334 | Hoodie, hood, jeans, cap, trainers, head and skin (clothes neutral, tinted at runtime) |
| `chaser` | 512 | 18 476 | 15 880 | Pixel-pattern uniform, patrol cap, boots, head, the sleeve patch |

## Needed

The CC0 texture hosts were unreachable from the environment that built this skin (`ambientcg.com`, `polyhaven.com`, `dl.polyhaven.org`: refused by the network policy), so every texture above is a procedural fallback. Real photographed CC0 textures would improve the look most here, in this order:

1. Asphalt albedo + normal, 1K, downscaled to 512 / 256 (for example ambientCG "Asphalt" series or Poly Haven "asphalt" textures, CC0).
2. Granite or concrete slab paving albedo + normal, 512 / 256.
3. Plaster and brick albedo to replace the painted wall base in the facade atlas (keep the atlas layout in `src/skins/layout.json`).
4. A leaf/foliage alpha card (horse chestnut or similar), 512.
5. Fabric detail: cotton fleece, denim twill and canvas, to multiply into the character atlases.

To swap one in: replace the painter's output with the photo (same pixel size and layout region), run `npm run assets`, then `npm run build && npm run budget`, and add a row with its source URL, author and licence here.
