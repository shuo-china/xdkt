# Equipment frame safety-margin QA

Target: retain equipment-frames-flat-first-20261113 double rounded rim and solid fills; increase the transparent safety margin slightly. Chosen minimum: 2 → 6 source pixels on all four sides of all seven equipment-frame sprites.

Source: art-source/ui/equipment-frame-safety-20261113/before/assets/resources/art/popup-skin.png and unchanged slice definitions. Implementation: current popup-skin.png, actual game GPU captures at 1207×2147, 390×844 and 320×568 (deviceScaleFactor 1). Full-view combined evidence: reports/equipment-frame-safety-20261113/before-after.png. Focused combined evidence: gutter-comparison.png shows the same allocated green frame rectangle at 2× pixel scale, with prior and final frame together. Rectangle outlines in that comparison are QA guides only.

Findings: no actionable P0/P1/P2 issues. Seven frames have at least 6px fully transparent gutters, retaining centered shapes. Frame art is uniformly reduced by roughly 4% inside the original slice to create the new outer space. The equipment icons and hit targets have no scale or position change. Selected frame remains hollow and its center does not change the brown fill beneath it.

Fidelity surfaces:
- Typography: no text or badge changes; no ordinary labels introduced.
- Spacing/layout: same compact 2×2 worn groups, 124px cells, categories, grid, avatar/shadow, footer and original click areas. Only bitmap visible extent contracts slightly inside its existing canvas.
- Colors: six center fills remain exact original single RGB values. Actual GPU samples at 108 points agree within one channel level at small sizes, including a selected brown tile.
- Image quality: reuse the existing approved artwork with premultiplied uniform resampling; no redraw, color change or image generation. Original rim proportions/corner shapes preserved; protected canvas margins expanded.
- Copy/content: all equipment names, item textures, sizes, stats, ownership, actions and saved data retained.

Validation: exactly one runtime PNG changes, 5420 other assets byte-identical, no runtime additions/deletions. Atlas pixels outside seven frame rectangles differ by 0. PNG dimensions, meta UUID, slice JSON and all TS are unchanged. Typecheck, Creator build and six compiled TS mappings pass. Source/compiled/actual HTTP atlas hashes match. Three viewport category, detail/back, storage, single-shadow/no-scenery and six-color GPU checks pass with errors/warnings 0. The existing 2→2-group preview layout was not altered.

Comparison history: before/after views are opened together in before-after.png and gutter-comparison.png; no follow-up visual fixes needed. Initial test startup found the local 9400 service stopped; it was started in a hidden background process and checks completed. Preparation metadata was awaited before modifying the atlas. No runtime logic was changed to address QA.

Limits: physical mobile devices/native touch not tested. No user browser or save controlled. Creator retains two existing configuration notices. Unchanged TS unit tests were not repeated.

final result: passed
