# Portrait world map — selected first design

Source visual truth: E:/game/Project/art-source/ui/world-map-portrait-continent-20261113/selected-reference.png.
Implementation: E:/game/Project/reports/world-map-portrait-continent-20261113/390-installed-world-map.png.
Route: independent local origin http://127.0.0.1:9533/?map=mengzhong. Primary game files separately checked at port 9400 by HTTP and full compiled source.

Viewport and normalization: source 853×1844, contained into a 390×844 CSS comparison canvas without stretching; the one-pixel spare row is padded. The saved implementation is 390×844 pixels. Browser DPR is approximately 2 and the game canvas is 780×1688 pixels; the in-app screenshot API returns the CSS-size 390×844 capture. Both sides of visual-comparison.png are normalized to the same CSS size. State: world map open, stone-tomb selected, same eight names, travel disabled.

Full-view comparison: reports/world-map-portrait-continent-20261113/visual-comparison.png.
Focused detail comparison: reports/world-map-portrait-continent-20261113/detail-comparison.png.
Long-title check: reports/world-map-portrait-continent-20261113/390-installed-forest.png.
Responsive captures: 320-installed-release-world-map.png (320×568), 1280-installed-release-world-map.png (1280×900).

**Findings**

No remaining actionable P0/P1/P2 issues in the requested portrait map or tested interaction states.

- Fonts and typography: Chinese serif labels retain the selected design's hierarchy. Map names are dynamic, single-line, at least 14 CSS px. Long selected names shrink within their title area without splitting the name. Description wrapping is explicitly balanced and automatic wrapping is disabled to avoid a lone final glyph. The disabled action retains its raster lettering. Small differences in live font rasterization are accepted.
- Spacing and layout: the 390×844 header, hint and detail areas follow the selected reference proportions. All eight named regions are visible without horizontal panning. Hit regions are at least 44×44 CSS px and do not overlap at the five geometry-tested sizes. The short 320×568 screen contains the whole continent with side gutters; desktop uses a centered portrait column. These are intentional aspect-preserving responsive behaviors.
- Colors and tokens: warm brown/copper header, light parchment plaques/detail, amber selected plaque and original biome colors are retained. The current-location badge uses the game's existing small green 当前 raster rather than the concept's orange pin.
- Image quality and assets: real generated raster terrain and raster UI pieces are used. No code-drawn replacement artwork. The clean map is 949×1658 and is rendered without distortion. Cleanup regeneration retains the first design's four staggered paired tiers and landmarks; local architecture and exact scenery pixels differ from the concept and are not claimed pixel-identical.
- Copy and states: exact eight existing names are retained, hidden novice village remains hidden, information changes with the selected region, and 传送未开放 stays disabled. No prices, unlock levels or travel rules have been introduced.

**Comparison history**

1. Initial complete-screen cleanup exports had the wrong aspect. They were retained as unused creation evidence. Replaced the scene with a map-only 949×1658 export that matches the original central-scene aspect, and rendered UI sections separately.
2. Initial browser comparison found extra top/bottom map bands and an orphaned description glyph. Evidence: 390-initial-spacing.png. Fixed header/detail/hint proportions and balanced description lines. Re-captured at 390×844.
3. Long title 森林试炼场 wrapped as a broken name. Evidence: 390-forest-selected.png. Disabled automatic name/title wrapping and used shrink-to-fit. Final evidence: 390-installed-forest.png.
4. Desktop font metrics still produced a final description glyph on a second line. Evidence: 1280-release-world-map.png. Disabled automatic description wrapping, retaining explicit balanced newlines. Final evidence: 1280-installed-release-world-map.png and final source mappings.
5. Final same-state full-view and focused comparisons were inspected together. No further P0/P1/P2 changes were required.

**Validation**

- Typecheck and full npm test pass; geometry/landmark tests are part of npm test.
- Creator 3.8.8 build and finish-build pass. Complete MengzhongWorldMap.ts and world catalog mappings match the immutable installed snapshot and current primary build; both new PNGs are byte-identical to their generated originals. Primary and snapshot HTTP verify PNGs, catalog and containing JavaScript.
- Final CUA runs at 390×844, 320×568 and 1280×900 each performed eight actual region clicks, checked title/disabled state, animation pause, return and unchanged storage after reload.
- Additional actual inputs checked eight landmark clicks, both portal entry surfaces, drag cancellation, wheel zoom/reset, Escape, open-map resize/close restoration and cave→town→world-map return. Earlier core-input evidence predates only the final description wrapping property.
- Browser error/warning logs are empty. browser-installed.json records the final observed executions and screenshots; its raw point-array binding was not retained by the persistent REPL closure, so raw point lists are kept only in the preceding browser.json.
- Scope inventory distinguishes this task's two modified runtime files/five new resource files from concurrent town ground art and shared DemoGame changes. Concurrent work was preserved, not rolled back or fully certified here, including the later registered town-road-soft-ponds road/pond/collision revision.

**Follow-up polish and limits**

The existing green current-location badge and minor regenerated scenery/font differences are accepted small differences from the concept. No physical phone, native touch or user's 9400 browser/save was operated. The in-app browser viewport override required a cold reload before initial input verification; that environment-only attempt and the early server-before-copy startup error remain in the QA history. Creator's two existing configuration diagnostics remain in logs.

final result: passed
