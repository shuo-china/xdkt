Current bloodstone sizing: bloodstone-membership-sizing-20261115. Uses membership footprint and a 52 CSS px close 14 px below the card. Final four-size real upgrade/storage/resize QA and primary 9400 checks passed. Concurrent public card and resource row preserved; see reports/bloodstone-membership-sizing-20261115/summary.json.

**Findings**

No actionable P0/P1/P2 differences remain for the selected bloodstone upgrade screen.

**Source and comparison evidence**

- Source visual truth: E:/game/outputs/bloodstone-upgrade-three-designs-20261115/displayed-2.png (the second image actually displayed in this chat, 853 × 1844).
- Primary implementation: E:/game/Project/reports/bloodstone-upgrade-selected-second-20261115/primary-390.png (390 × 844).
- Full comparison: E:/game/Project/reports/bloodstone-upgrade-selected-second-20261115/design-comparison-primary.png.
- Focused content comparison: E:/game/Project/reports/bloodstone-upgrade-selected-second-20261115/design-comparison-content-primary.png.
- State: rank 1 原生血晶 → rank 2 铜托血石, recovery 1点/秒 → 2点/秒, 100% success, 80 yuanbao.
- CSS viewport 390 × 844; IAB uses its existing 200% browser zoom/DPR ≈ 2. The viewport override was doubled to obtain the actual CSS size, verified from innerWidth/innerHeight. Screenshot API returns a CSS-resolution 390 × 844 PNG. The source is aspect-preservingly contained into 390 × 844 (approximately one pixel of spare height); focused crops preserve aspect ratio.
- Both combined images were opened and inspected directly. Full view checks the entire shared modal assembly; focused view checks gem silhouettes, names/ranks, table columns, currency spacing, arrow, divider and action.

**Required fidelity surfaces**

- Fonts/typography: reused the project's existing Source Han bold font with dynamic Chinese labels. The generated reference's letterforms/weight are not claimed to be pixel-identical. Actual rendered body text is at least 14.2668 CSS px in the tested 320 × 568 short view. All names and recovery/cost values remain readable.
- Spacing/layout: paired stone artwork and identities, three-column single-attribute comparison, success row, ingot cost and wide action follow the selected composition. The existing public ModalTemplate determines outer placement, detached close and current transparent card margin. Those deliberate differences from the generated full-screen framing preserve the user's explicit shared-template requirement.
- Color/tokens: current flat #efe3d5 public paper retained; warm brown body text and green upgraded recovery retained. Original pixels from the selected image supply the cyan button, gold arrow and diamond. No new paper texture or brown inner surround is added.
- Image quality/assets: all eight current/next stone icons come from existing source PNGs and are scaled uniformly. The chosen generated image is copied byte-for-byte as a small UI atlas; native SpriteFrame rectangles plus stencil clipping display only its arrow, diamond and empty button strips. It is never used as a full-screen background. Live button text remains editable for upgrade and max-level states. Original alternate Top Heroes arrow/diamond assets remain documented as unrendered fallback resources.
- Copy/content: real EconomyStore rows supply names, ranks, recovery, success probability and yuanbao cost. No mock wallet balance or invented rule is written to data. Eight tiers and real 3→8 upgrades were checked; max-level and insufficient-balance states do not write storage.

**Comparison history**

- Initial P2: cost text touched the ingot frame. Moved the text anchor from x=88 to x=130; post-fix evidence is the focused primary comparison.
- Initial P2: reused pale-blue button and small native decorations differed from the selected cyan button/arrow/diamond. Replaced them with unchanged selected-design pixel slices; post-fix evidence is the focused primary comparison.
- Initial P2: Cocos integer font sizing produced 13.9633 CSS px in the shortest view. Expanded label boxes and rounded requested font sizes upward; final actual minimum is 14.2668 CSS px. See geometry-320-short.json.
- Blocking intermediate build issue: concurrent world-map code expected regionPreviews before its owner finished updating the catalog. Earlier isolated builds failed complete startup. Rebuilt current consistent code/data without modifying or rolling back the world-map work. Final primary and isolated builds match all 78 full TS sources and 31 full JSON resources; full startup flags and worldMap availability pass. Earlier failures remain in qa-history-notices.json and browser-diagnostics-raw.json.
- Rejected partial copy, browser zoom calibration, dynamic-atlas UUID assertion correction, pre-ready CDP probe timeouts and existing Creator configuration notices are retained in qa-history-notices.json.

**Interaction and build validation**

- Typecheck and complete npm test passed; primary and dedicated Creator builds exited 36 and finish-build completed.
- Complete TS/JSON/native-art checks passed for both builds; 48 HTTP SHA checks passed at each origin.
- Tested 390×844, 320×568, 390×1000 and 1280×900, including open/close, safe bounds, live resize and >=44 CSS px action/close targets (minimum action height 44.5696).
- Real upgrade charged exactly 80 yuanbao and changed only revision, stone and yuanbao. Insufficient and max-level actions were atomic; reload preserved all storage.
- NPC function routing and equipment-detail button entry both use the shared public modal. Actual mouse events operated upgrade/close; Escape returned to the equipment detail.
- All eight tier identities/frames and real upgrades 3→8 were checked.
- Final clean full-start run: page errors 0, console errors 0, console warnings 0. Primary 9400 normal-mode open/close checks also report 0/0/0 and unchanged complete storage.
- Test-origin storage was restored. The formal user browser was not used. No physical phone/native touch test is claimed.
- Concurrent maps, navigation and membership work are preserved; their complete workflows are outside this report's scope.

**Follow-up polish**

[P3] Generated text has slightly different glyph weight from the game's existing bold font. The existing font is retained for consistent native UI and dynamic data. No blocking visual issue remains.

**Implementation checklist**

- Selected second image resolved and archived.
- Shared modal reused without edits by this task.
- Dynamic before/after content and upgrade action connected.
- Required states, viewport sizes and persistence verified.
- Final screenshots, comparisons and historical notices saved.

final result: passed
