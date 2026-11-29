# World map: fitted chrome and explicit region order

Source: E:/game/Project/art-source/ui/world-map-ordered-fit-20261113/references/user-screen.png, plus the user's explicit latest order. The screenshot is a diagnostic before-state; its old order and oversized chrome are intended to change.
Expected six combat regions from top to bottom: 蜈蚣洞 → 石墓 → 沃玛 → 祖玛 → 魔龙 → 火龙. Forest trial and the main town remain above them.

Implementation evidence:
- reports/world-map-ordered-fit-20261113/390-final.png
- reports/world-map-ordered-fit-20261113/user-ratio-world-map.png
- reports/world-map-ordered-fit-20261113/user-before-after.png
- 320-world-map.png and desktop-world-map.png in the same report folder.

Comparison: the user's1630×1786 image is contained, without stretching, into a543×595 CSS comparison canvas. The actual corresponding capture is543×595. The two are placed together in user-before-after.png. A390×844 implementation capture was also directly inspected for region identity, controls and detail text. Browser DPR is approximately2; the screenshot API supplies CSS-size images. Both sides of the combined comparison use the same size/state (魔龙 selected). The actual region order intentionally differs according to the user's correction.

**Findings**

No remaining actionable P0/P1/P2 issues.

- Layout and spacing: header, map, hint and information panel use the same fitted width. Their projected browser bounds agree within0.1 CSS px at390×844,320×568,543×595 and1280×900. The old too-wide header/footer mismatch is removed. Normal portrait windows show all eight names at once; very short landscape windows allow vertical panning of the same-width map. The card stays inside the viewport.
- Typography: map names remain dynamic and single-line at least14 CSS px. The title, selected region, descriptions and disabled action are independently laid out. Compact cards use two rows for title/description beside the action. Chinese punctuation stays at the end of the preceding clause. No clipped or orphaned description glyphs were seen in the tested states.
- Color and controls: existing warm walnut/copper/parchment styling is retained. New blank raster frames and gray disabled button are used with native labels. The current-location badge remains the existing green 当前 asset.
- Imagery and fidelity: actual terrain, labels and hit polygons all follow the requested order. The boar tomb now occupies the upper-right second region, the stepped Zuma temple sits below Woma on the right, and purple dragon bones/keep are lower left. Other five region identities remain. Terrain regeneration is not claimed pixel-identical to its input; the986×1596 output is rendered at its actual aspect.
- Content: same eight names/IDs, same hidden village, same disabled travel and descriptions; no currency, level gate or travel rule introduced.

**Comparison history**

1. User evidence showed header/detail approximately twice the map's width at the reported window shape, plus a leading comma on a new description line.
2. The old width-first chrome and independently height-fitted scene were replaced by one fitted card. Header/detail/button artwork was separated into empty raster pieces so their labels and layout can respond independently.
3. The three-region art cycle, metadata, label anchors and polygons were installed together. Measured region centers and plaques are both in the requested order.
4. First rendered comparison passed at390×844. The same source then passed all32 actual name clicks, eight landmark clicks and the projected alignment checks across the four browser sizes. No visual fix/rebuild iteration was needed after that comparison.

**Validation**

Typecheck, complete npm test, Creator3.8.8 + finish-build pass. Tests include nine viewport shapes (the reported aspect at different scales included), exact art-center/name order, same-width geometry, aspect preservation, non-overlapping/reachable44px targets and Chinese punctuation wrapping.

Stable9540 and primary9400 build checks verify the complete world-map TS, full catalog, raw two PNGs and actual HTTP responses for the PNG/catalog/containing JavaScript. Actual CUA inputs checked32 name selections, eight landmark selections, return/normal storage/reload, pause of NPC animation, drag cancellation, zoom/reset, open-map resize, both portal entry surfaces, disabled notice and Escape. Browser errors/warnings:0.

The independent9540 origin was used for browser tests. User9400 tab/save was not operated. Temporary verification tab was closed and viewport override reset. Native touch and physical phones were not tested. Creator's existing two configuration diagnostics are retained. Concurrent registered town-ranking-board map/collision/art and monster/shared-source changes were preserved and attributed; their complete behavior is outside this task.

**Follow-up polish**

Minor generated texture/font-rasterization differences from the old screenshot remain expected. No implementation changes remain required for this request.

final result: passed
