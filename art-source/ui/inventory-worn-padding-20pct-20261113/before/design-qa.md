# Backpack and worn-slot padding QA

Target: remove the backpack's unowned wording and increase safe internal spacing; the later user instruction also applies the same spacing proportion to the character's worn equipment slots.

Implementation: longest visible subject side 68% of its cell, maintaining original aspect and centering from actual alpha>3 bounds. At least 16% margin on each side. Applies to backpack list/its detail and actual equipment in eight worn slots, including bloodstones. The 63 ordinary equipment PNGs and eight bloodstone PNGs remain unchanged. Backpack cells hide unowned text; backpack detail keeps a neutral preview label. Actual ownership and owned markers remain intact.

Evidence: reports/inventory-worn-padding-20261113/backpack-before-after.png combines prior and current 390×844 cell captures for all five categories at the same magnification. worn-before-after.png compares the current eight-slot layout with rendering-only filled item fixtures at the same viewport. equipment-panel.png is the revised filled worn view. Full captures at 1207×2147, 390×844 and 320×568 (deviceScaleFactor 1), detail captures and 97 worn rendering samples per viewport are saved alongside.

Findings: no actionable P0/P1/P2 issues. Unowned words no longer cover equipment artwork. All five categories in the backpack and all actual worn items share the same 68% visible-subject rule, centered with at least 16% margin. Empty slot-type placeholders retain their existing indication style. Worn placement, cell sizes and character preview remain unchanged.

Fidelity surfaces:
- Typography/content: unowned overlay and unowned detail wording removed; existing owned markers, item names, descriptions and true ownership counts retained.
- Spacing/layout: visible extent reduced from 76% to 68% in the backpack, consistently applied to worn items. Aspect/center and equal relative margins verified; no grid, category, slot/hit area or footer repositioning.
- Colors: original art, all six frame fills, 6px external transparent frame gutters and popup field unchanged.
- Image quality: original 512×512 equipment canvases and original bloodstone canvases rendered directly; no re-export, cropping, redraw or generation. Alpha bounds only determine geometry.
- Interaction states: backbone navigation, details/back, eight worn controls, reopen, reload and actual stored ownership pass. Rendering-only worn fixtures restore normal state before physical slot clicks and never equip or grant items.

Validation: typecheck and complete npm test pass, including actual-alpha tests for 71 PNGs at three cell sizes and two scale multipliers. Creator/finish-build, six complete TS source mappings, 71 compiled PNG hashes and source-scope checks pass. Three browser viewports each validate 63 backpack list items and 97 worn rendering samples; desktop 63 physical backpack detail clicks, mobile 10 each, and all eight worn controls per viewport. Original localStorage values remain unchanged; errors/warnings 0. No P0/P1/P2 visual revision was needed after opening the combined comparisons.

Scope: four existing TS files change (BackpackPanel, BackpackIconLayout, EquipmentViews, PopupManager); 5419 other assets unchanged, no runtime additions/deletions. The generic equipment icon function and equipment list/detail/replacement/recycle/pickup sizing remain independent. The compact 2×2 worn layout and one ground shadow remain. All PNGs, metadata, catalog, drop parameters, economy and saves remain unchanged.

Limits: no physical mobile/native touch test; user browser/save not controlled. Creator's two existing build-configuration notices retained. Old backpack-only verify/compiled commands forward to this revision after registration.

final result: passed
