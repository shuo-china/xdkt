# 装备强化详情 · 本聊天显示第 2 版

final result: passed

Source visual truth: E:/game/Project/art-source/ui/equipment-enhancement-selected-second-20261115/selected-displayed-2.png
Source SHA256: 819847b3e3edcc24045666c531296cd8cb9410cbbc5299e7dae423662ab1bf3e
Implementation: E:/game/Project/reports/equipment-enhancement-selected-second-20261115/final-390x844.jpg
Comparison: E:/game/Project/reports/equipment-enhancement-selected-second-20261115/design-comparison.jpg
Primary current game: E:/game/Project/reports/equipment-enhancement-selected-second-20261115/primary-390.jpg

The selected image is the second generated-image result actually displayed in this chat, 1190 × 1322 pixels. It uses a natural modal canvas rather than a full 390 × 844 screen. The user explicitly required the CURRENT public modal. Therefore the latest shared card/header/corners/close, current game equipment artwork, existing balances, integer attributes and progression rules take precedence over the generated example shell and example item artwork.

## Evidence and normalization

The main design comparison uses the same Tianlong necklace +3 → +4 state, attack 4–13 → 5–15, 76.92%, 25,400 gold / 3 yuanbao and owned 100,000 / 100. Source paper content [190,150,814,1016] and implementation paper content [18,148,355,496] are normalized proportionally to 390 pixels wide and shown together. The comparison explicitly excludes pixel identity of the public shell and the obsolete generated necklace illustration, as those are intentional constraints.

The implementation screenshot is 390 × 844 CSS px and JPEG pixels; browser DPR 2 was separately verified. Screenshot output is normalized by the IAB capture to CSS pixel dimensions. Complete supported-size screenshots: normal-320x568.jpg (320 × 568, DPR 3), normal-390x844.jpg (390 × 844, DPR 2), final-1280x900.jpg (1280 × 900, DPR 1). The 390 × 1000 runtime geometry/DPR 1 checks also passed, but the IAB screenshot was capped to 905 px high; that image is partial evidence and is excluded as a complete viewport capture. Earlier clipped captures are retained in history and are not counted as successful screenshots.

## Findings and comparison history

- First visual pass: blocked. A 200% browser zoom/surface mismatch exposed stale font sizes after resizing, causing footer collisions; SpriteFrame assignment reset the currency nodes to native texture sizes. Fixed by a before-draw layout-key check and explicit currency transform dimensions after assignment.
- Second visual pass: blocked. The footer approached the latest public card ornaments and the enlarged item slightly exceeded its frame. Fixed by changing detail height 1380 → 1440 and the hero icon scale factor 1.75 → 1.5.
- Final visual pass: passed. The combined comparison shows the selected two-item progression, arrow, current/next level and attributes, green probability band, unboxed fee/owned grouping, blue primary button and three explanatory footer lines. There are no remaining actionable P0/P1/P2 issues in the checked states. The complete 320, 390 and 1280 captures were reviewed, with additional focused inspection of the probability, fees, button and footer region.

## Required fidelity surfaces

- Fonts/typography: existing original bold font, actual live labels, clear title/level/amount hierarchy. Measured minimum actual body text across tested viewports was 14.289 CSS px. Target-image text is not baked into the game. Existing range formatting uses '-' rather than an en dash.
- Spacing/layout: both item frames are independent of inventory-cell normalization; five-category list spacing remains Y239 / grid310. The public shell is retained. Footer and controls stay inside the checked viewport; the smallest action was 44.5696 CSS px and shared close about 52 CSS px.
- Colors/tokens: existing warm paper/gold card and current public corners remain. Blue/green comparison frames indicate current/next state, without modifying equipment tier. Target attributes and chance use semantic green.
- Image quality/assets: current original item textures remain proportional and are identical in both comparison states. The selected second PNG is copied byte for byte; only native blank control strips and masked arrow/diamond pixels are rendered from it. No whole-screen background, generated example text or generated sample necklace is used. No new generation calls.
- Copy/content: equipment name/type, current/next levels, rounded attributes, probability, failed level, actual gold/yuanbao fees and owned amounts are production-bound. Unlimited progression, +18% per level, floor rounding and failure costs remain unchanged.

## Interaction and build evidence

- Actual NPC bubble, category and owned-equipment clicks; all five categories.
- Escape from detail to list, then Escape to game; one public close returns to game; opening/closing preserves full storage.
- Production PRNG seed 46: +3 → +4 success costs 25,400 gold / 3 yuanbao; +4 → +3 failure costs 29,400 / 12. Live wallet refreshes correctly.
- Insufficient gold gives visible feedback with no save write. Exact save survives reload.
- Real integer-floor example 0–1 → 0–2, and actual +10 → +11 with next +12.
- Four CSS viewport/DPR geometry checks: 320×568/3, 390×844/2, 390×1000/1, 1280×900/1. Open-window resizing preserves saves.
- Final independent origin and primary 9400 browser checks had zero console warnings/errors. Main 9400 uses actual owned gear and no test fixtures, with full storage unchanged after open/close.
- Typecheck, complete npm test, standard Creator build, independent Creator exit 36 and finish-build passed.
- Final independent 13,557-file snapshot was frozen with source/build/copy SHA stability. Its initial full 78 TS / 31 JSON identities passed. Later unrelated BloodstoneUpgradePanel.ts and DemoGame.ts differences are listed, preserved and not certified. Required enhancement/public-modal/economy sources still match.
- Primary current build independently matched all 78 current full TS / 31 JSON at verification. Both origins passed 44 HTTP SHA identities including ten related original PNGs. These statements certify enhancement and its required dependencies, not the complete behavior of unrelated simultaneous changes.
- The two enhancement TS files are the only owned existing runtime modifications. One selected original PNG, its meta and directory meta are added. All 4,430 baseline PNG byte identities remain unchanged.

## Limits and follow-up polish

No physical phone or native device touch was tested. Browser mouse events were calibrated to exact CSS coordinates; unsupported raw touch/key commands and shared-preview loading failures are retained in qa-history-notices.json and not counted as passes. QA fixture storage was restored before returning to the normal preview. The ordinary preview initializes its normal save through the game itself. No operations were performed in the user's Chrome window.

P3: generated illustration and font rasterization differ from live assets because existing equipment art and a reusable dynamic UI are deliberately preserved. The current public modal is an explicit user constraint.

Implementation checklist: complete. No required fixes remain.

