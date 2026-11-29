# Backpack visible-subject layout QA

Target: weapons, outfits and accessories in the backpack must use the same visual sizing method. The prior source PNGs all have 512×512 canvases, but accessories have 420px subjects while most weapons/outfits occupy approximately 512px.

Implementation changes: backpack list and its own detail use the same measured visible-subject function. The longest visible side is 76% of the 112-unit item cell (85.12 units), centered from alpha>3 bounds with original aspect ratio. The shortest side keeps its natural proportional space. Minimum longest-side safety margin is 12% per side. The shared equipment view geometry function is unchanged.

Evidence: reports/backpack-subject-unified-20261113/subject-comparison.png puts prior and current real 390×844 game cell captures for weapon/outfit/bracelet/ring/necklace in one combined input, magnified 2× with nearest-neighbor for inspection. Full captures at 1207×2147, 390×844 and 320×568, deviceScaleFactor 1, are saved per kind. 63-item runtime geometry samples and 83 physical detail clicks are in browser-validation.json. Source PNG alpha bounds and SHA values are in icon-bounds.json.

Findings: no actionable P0/P1/P2 issues. Accessories now share the same longest visible extent as weapons/outfits. Round and narrow items keep their proportions; their shapes were not stretched to a square. Foreground and outline pixels are complete in the viewed item cells and detail captures. Existing ownership labels and partial scrolling rows are retained.

Required fidelity surfaces:
- Typography: existing backpack labels, item descriptions and ownership text unchanged.
- Spacing/layout: cell size, frame geometry, 6px frame safety gutters, scroll grid, headings and footer unchanged. Visible-subject center is zero in both axes, with 12% minimum margin. Existing row scroll clipping is intentional and unchanged.
- Colors: original 63 PNGs, frame atlas and popup field are byte-identical; no recoloring.
- Image quality: original 512×512 textures and alpha are retained. Rendering uses measured source bounds and equal-axis scaling; per-item centering offsets only compensate transparent padding. No new art or image generation.
- Copy/content: 63 catalog entries, ownership, counts, economic rules and saved data retained. Backpack remains preview-only for unowned catalog entries.

Validation: unit test independently decodes all 63 actual PNGs, validates bounds, visible extent, centers, aspect/rotation, scale multiplier, fallback and no data mutation. Typecheck and complete npm test pass. Creator build/finish-build, six complete TS mappings and 63 compiled PNG hashes pass. Browser checks all 63 list icons at three sizes; desktop physically opens 63 details and each mobile viewport opens first/last per kind (10 each). Navigation to equipment/backpack, one ground shadow, reopen, reload and all localStorage values pass, with errors/warnings 0.

Scope: one existing TS modified (BackpackPanel), one TS geometry helper and its generated meta added. 5420 other existing assets unchanged. PNGs, catalog, drop scales, current 2×2 equipment layout, original equipment presentation function, safety frame atlas and source pointers retained. No game-map change.

Comparison history: the first post-build runtime comparison passed; no visual correction was needed. Prior and current five-kind captures are normalized to the same viewport and cell size. Before artifacts are preserved.

Limits: independent headless browser checks only; no user's browser/save was controlled and no physical mobile hardware tested. Creator's two existing build-configuration notices remain logged.

final result: passed
