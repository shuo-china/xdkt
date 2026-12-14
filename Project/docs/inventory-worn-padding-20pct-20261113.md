# Backpack and worn equipment: 20% safety margin

User refinement: increase the shared safety margin from 16% to 20% on each side.

The visible alpha>3 subject retains its original aspect and center. Its longest side is now 60% of the cell at the default display multiplier, so every edge has at least 20% clearance. This applies to the backpack list, its details and actual equipment in all eight worn slots, including bloodstones. A 112-unit cell displays a subject up to 67.2 units; a 124-unit worn cell up to 74.4 units.

Only the ratio constant in BackpackIconLayout.ts changes at runtime. All 5422 other assets remain byte-identical to the before snapshot. The 71 source/compiled PNGs, compact 2×2 worn arrangement, character, shadow, cell frames, ownership and unowned-label removal remain intact.

Validation: typecheck and complete npm test pass, including real-alpha bounds for 71 PNGs at three sizes and two display multipliers. Creator/finish-build succeeds; six full TS source mappings and all 71 native PNG hashes match. Independent headless Chrome at 1207×2147, 390×844 and 320×568 verifies each of 63 backpack rows and 97 worn-slot samples, backpack details, all eight worn controls, navigation, reopen/reload and unchanged storage. Browser errors/warnings: 0. Actual 390 worn-filled and backpack-bracelet screenshots inspected; no actionable visual issues.

Evidence: before-390-*.png preserves the prior 16% version. Current 1207/390/320-*.png captures are in this report directory; browser-validation.json and compiled-validation.json retain geometry and scope results. Filled-slot fixtures affect rendering only and restore actual state before interaction checks.

Limits: no physical mobile test; no control of the user's browser/save. Build logs are retained, including Creator's existing internal task termination diagnostic; successful completion and compiled outputs are checked independently. No art generation or source-image changes.

final result: passed
