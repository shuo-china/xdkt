# Default character: approved brown head, original body

Only the default male head is replaced. Original body, clothes, gloves, shoes and all non-head atlas pixels are restored byte-for-byte from the pre-remake snapshot. Other characters, outfits, equipment, animation clips and gameplay are unchanged.

Start: npm run serve from E:\game\Project.
Game: http://127.0.0.1:9400/
Enlarged real-game preview: http://127.0.0.1:9400/character-remake-preview.html
After a later build, copy this folder's character-remake-preview.html to build/web-desktop if the custom page is missing.

Validation: npm run verify:resources; npm run typecheck; npm test; npm run build; node art-source/characters/head-only-20261110/verify-installed.cjs.
The combined head follows the existing neck/head bone; independent eye blinking and mouth swaps are not retained.

Previous full-body version backup: before/. To undo this revision: python art-source/characters/head-only-20261110/install.py restore, then npm run build. The pre-remake original remains in ../legends-default-male-20261110/before/.
