# Brinewick sprite test · locked visual specification

18 December 2026 · Preview assets only

## Scope and reference gate

Use the first textured Salt & Iron Mage as the reference. Keep its smooth hood, paired brass shoulders, hanging blue cloth, dark face and bright staff tip. Use three reference views from the same approved render (full silhouette, face and collar crop, weapon crop). Render only the Mage first. Compare it at battlefield size and in detail. The outline must retain at least 95% intersection over union with the source at equal registration. Check the three landmarks before unlocking the remaining six. Save the anchor fingerprint with the build.

## Rig and surfaces

- One orthographic view from (0, −21, 11), a five-unit square, 640 samples across, transparent film. The kit uses local Blender units. Shoulder joint height 2.34, collar 2.54, hood centre 2.91, hood radius 0.507, belt 1.57 and right grip (1.05, −0.51, 2.12). Keep these fixed for Mage, Ranger and Warrior. Change sleeves, headgear, mantle, weapons and off-hand gear. Keep the longest weapon endpoints inside the frame and shafts at roughly 0.06 units radius.
- Enemies retain their own anatomy. Keep the four local silhouettes distinct through pincers, tail, hunched arms and a suspended core. Preserve the approved materials, weave and individual fur strands. Avoid outline strokes.
- Warm key from upper left, cool backlight, grazing-angle Fresnel lift and material bump detail. Bake ambient occlusion into the sprite appearance and render a separate transparent ground-contact mask from the same geometry. Keep the mask separable for shared floors. Use a soft, weaker contact for the hovering Wisp.

## Delivery contract

- 256 × 256 RGBA sprites. One common floor pivot (128, 224), normalized (0.5, 0.875). Last opaque contact row 223 for grounded actors, within one pixel at alpha 128. Wisp floats 20 px above that baseline. Keep at least four transparent pixels on each boundary. Do not trim or rotate.
- One shared 32-entry sRGB palette plus continuous coverage alpha. Quantize after linear-light filtering in premultiplied space. Use the same geometry and alpha for normal, alternate and hit. Provide a 32 × 3 lookup strip, a numeric remap and separate source indices. The alternate exchanges warm and cool materials. The hit frame intentionally compresses midtones toward pale ivory while retaining distinct shadow shapes. Preview it for about 85 ms.
- Column order: Mage, Ranger, Warrior, Mud Crab, Drowned Rat, Waterlogged Corpse, Bog Wisp. Rows: normal, alternate, hit. Each cell has a 4 px transparent gutter on all sides, stride 264. Atlas 1848 × 792. Publish frame rectangles, pivot, sample bounds and texture encoding.
- Standard PNGs use straight alpha. Also ship a premultiplied linear RGBA8 stream, no header, top row first. Use ONE and ONE_MINUS_SRC_ALPHA in linear space. Never multiply twice. Verify RGB ≤ alpha on every packed pixel and zero RGB at zero alpha.
- Draw ground masks first. Stable-sort actors by world foot Y ascending, then stable ID. Place each image at ground position minus its scaled pivot, including the Wisp. Exercise overlapping actors on dark and light grounds.

## Acceptance

Verify all 21 cutouts against the atlas and lookup table pixel for pixel, including partial alpha. Check atlas bounds, shared palette cardinality, floor alignment, distinct variants, transparent corners and a change of depth order. Inspect a light and dark preview at normal size. Store the report and reproduction sources with the exports.
