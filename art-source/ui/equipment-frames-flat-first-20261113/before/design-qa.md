# Equipment preview QA

Source visual truth: art-source/ui/equipment-preview-plain-20261113/user-reference.png (179×211). Latest scope uses the reference for an isolated avatar plus one ground shadow; the game keeps its existing live avatar and outfit/weapon updates. Full-page second-design changes were withdrawn by the user and archived.

Implementation: reports/equipment-preview-plain-20261113/equipment-panel.png (390×412 crop from 390×844, deviceScaleFactor 1). Full captures: 320×568, 390×844, 850×1280 and 1207×2147. Reference and implementation are compared as content regions without stretching the avatar.

Combined full-view and focused evidence: reports/equipment-preview-plain-20261113/comparison.png contains the prior page, current page, and supplied avatar reference together. Pixel comparison: outside the preview region and the top scene strip, 0 pixels differ in the 390 crop.

Findings: no remaining P0/P1/P2 findings for the latest narrowed scope. The courtyard is absent. The main popup field is visible at all five sampled GPU points (RGB 226,194,172, ±1 at small sizes). Exactly one Shadow remains. The native live figure, equipment icons and layout retain the existing game assets and transforms.

Required fidelity surfaces:
- Typography: original font, sizes and labels unchanged.
- Spacing/layout: original slots, categories, grid, shell and footer transforms retained; original preview position [-14,-430] and skeleton scale [.58,.58].
- Colors: no new background; existing flat #E2C2AC popup field.
- Image quality: original live Spine character and ground shadow; no rasterized mockup, newly generated background or substituted equipment icons.
- Copy/content: original live page strings and ownership retained.

Comparison history: the earlier full-page attempt was withdrawn after the user narrowed the request. Its enlarged worn ribbon and changed layout do not survive in runtime files. The final implementation removes only the original courtyard's three creation lines; no post-comparison changes were needed in this narrowed pass.

Primary interactions checked: five navigation entries, equipment detail/back, current-position close, loading cancellation, standalone anchors, persistent navigation and unchanged storage/pause state. Browser console errors/warnings: 0. No existing user browser was controlled. Physical mobile hardware was not tested.

Implementation checklist: complete source, compiled mapping, four viewport and real GPU checks; saved reference and before/after evidence.

final result: passed
