# Character details in the shared public modal

final result: passed

Source visual truth: `E:/game/outputs/character-detail-public-modal-20261113/revised-design.png`, plus the user's later instructions to narrow the popup, use content height, and then widen it slightly. Final width is 76% of the actual game canvas; the previous 84% and 72% versions are retained as history.

Implementation: `E:/game/Project/reports/character-detail-public-modal-20261113/main-after-390.png`.

The selected original direction was the first displayed concept. The later request explicitly replaces its independent frame/title with the current shared `ModalTemplate`, removes 人物 and 战士, keeps the real Lv, and reduces the interior. This is the implemented target.

## Comparison evidence

- Full view: `visual-comparison-390.png` combines the revised mock, the prior public version, and the final actual game at the same 390 x 844 CSS viewport.
- Focused modal: `focused-modal-comparison.png` compares the actual modal region, preserving each crop's aspect ratio.
- Focused text/icons: `focused-attributes.png` enlarges native text and values for legibility review.
- Reference pixels 852 x 1846 are normalized to 390 x 844 for full-view comparison. Actual main screenshot is 390 x 844, one screenshot pixel per CSS pixel. Browser viewport overrides are verified from `innerWidth/innerHeight`, rather than relying on the requested override dimensions.
- Native current appearance and data deliberately replace the image-generated character and sample values. The game HUD/background and original fixed navigation remain the real game. The generated mock's equipment background and alternate footer are not installed.

## Final findings

No actionable P0/P1/P2 findings remain.

- Fonts/typography: Microsoft YaHei, bold, native Cocos labels. Only live `Lv.N` is shown above the scene. No visible 人物/战士 title or inner title plaque. All visible tested text stays at least 14 CSS pixels. Long actual ranges use a second baseline and measured font widths, rather than shrinking or substituting mock numbers. Label heights grow with the minimum font size.
- Spacing/layout rhythm: the common modal uses 76% canvas width. Height is `70 + actual rendered content height + 40`, capped only by the viewport including the detached close and fixed navigation. Uncapped cases have zero scroll/extra fixed height. Short cases scroll natively; very narrow content switches to one column. The root hit bounds are resized to the actual modal height.
- Colors/tokens: the shared peach paper is supplied by the unchanged public ModalTemplate (`#f7dfce`); no private paper or inner frame is drawn. Brown text, subtle copper dividers, green drop bonus. The shared panel/close PNGs and their UUIDs remain byte-identical.
- Image quality: the current native Spine avatar, actual weapon/outfit/back accessory, one native shadow, retained generated castle platform, and one raw transparent icon sheet. The sprite sheet remains original RGBA bytes; only Cocos frames/masks/sizing are used. No rasterized character or baked attributes are installed.
- Copy/content: current CharacterStats supplies identity, XP, max health, recovery, attack, defense, crit, crit damage, attack speed and drop bonus. The visual heading extracts only its Lv component. Existing combat, economy, progression and inventory rules are unchanged.

## Browser validation

Independent IAB, frozen final build on 9573; main 9400 checked in a separate owned IAB context. The user's formal Chrome tabs and actual Chrome saves were not operated.

| CSS viewport | minimum visible CSS font | actual source height | desired source height | viewport cap | native scroll range |
|---|---:|---:|---:|---|---:|
| 390 x 844 | 14.056 | 1220.15 | 1220.15 | no | 0.00 |
| 320 x 568 | 14.210 | 1528.85 | 1528.85 | no | 0.00 |
| 320 x 844 | 14.232 | 1528.85 | 1528.85 | no | 0.00 |
| 1280 x 900 | 14.363 | 1135.10 | 1135.10 | no | 0.00 |
| 320 x 460 | 14.087 | 1633.20 | 1684.10 | yes | 50.90 |

All five viewports pass: common frame visible, no private title/class, correct 76% width, true content height or viewport cap, >=44 CSS px common close target, no overlap with fixed navigation, eight exact battle values, real native appearance, native scrolling, both close paths, five navigation pages, full storage preservation and reload.

An isolated valid save and ordinary equipment UI actions additionally verify real level 35, XP 85000 / 93500, a +1000 weapon changing actual attack from 32–35 to 1478–10890, and native Tianlong outfit/back accessory. The entire test storage is restored. Error retry, cancellation during load, live resize, Escape and nested pause ownership pass. Final independent and main-load console checks: errors 0, warnings 0.

## Iteration history

- Initial accepted first image used a standalone frame and larger layout; user's correction supersedes that frame. Its original source/before/build/QA history remains in the first installation directory.
- Public frame began at 84% width with a fixed body. User requested a narrower popup with content height; 72% was retained as an intermediate, then user requested a little wider. Final is 76%, with actual content height.
- Long actual attack values at 320 width initially shrank; the value baseline now uses the full row width and native font measurement with padding. Post-fix large-value evidence: `actual-equipment-and-experience-320.png`.
- Very short screens exposed fixed label box heights; level/XP/section boxes now grow with text. Final 320 x 460 minimum font is recorded above.
- A test assertion initially compared world coordinates to an origin-free viewport; the test now includes the actual HUD world origin. The parent hit bounds now also match the content-height surface.
- Historical Creator EBUSY/build-switch 404s are retained in the first-installation and public QA history. Final build/source/HTTP/browser checks pass after completion. A hidden empty common title is excluded from visible typography metrics.

## Verification and limits

Typecheck, complete npm tests, Creator exit 36 and finish-build pass. Exact full source maps for 14 current TS files, 75 native PNGs (71 equipment plus new icons/retained scene/public panel/close), five complete JSON assets, and 160 actual HTTP responses across 9400/9573 pass. Public ModalTemplate/PopupPresentation, model/progression/economy, navigation and preview code are protected by hashes. Concurrent map/monster/detail changes are recorded separately and preserved; their full behavior is outside this review.

No physical phone/native-touch test, no complete new GPU shoot of every weapon/outfit combination. Actual default, current green outfit/curved blade, and Tianlong weapon/outfit/back are observed.

Implementation checklist: completed. No open approval or implementation step remains for this request.

Final visual review: opened the combined full-view and focused comparisons plus the native Tianlong/large-value 320 capture. The common shell, LV-only heading, actual avatar/data, narrower width, content height and readable text are confirmed. No actionable P0/P1/P2 difference remains. Minor optional polish: at two-column widths, paired statistics can use different baselines when only one value needs a second line; all values remain aligned to their own column edge and readable.
