# Default character facial animation and neck seam

The approved brown head now has separate left eye, right eye and mouth slots. The original full head is split into a clean underlying face plus independent expression patches. A dedicated looping Spine track (2, face_blink) blinks while standing, running or attacking; the original attack changes the mouth to open, returning to neutral in idle. The head is lowered 8 skeleton units and placed above the original collar, removing the gap without altering any body, clothing, glove or shoe pixels.

The 25 original animation payloads are byte-identical. Other outfits, NPCs, equipment, combat timings and gameplay remain unchanged.

Start from E:\game\Project: npm run serve
Game: http://127.0.0.1:9400/
Real-game controls: http://127.0.0.1:9400/character-remake-preview.html
Controls include idle, run, attack, blink, death and direction. If a later rebuild removes the custom page, copy this folder's character-remake-preview.html into build/web-desktop.

Rollback: python art-source/characters/face-animation-20261110/install.py restore, then npm run build. This restores the immediately prior head-only revision, including the script and active registration.

Rebuild art: python art-source/characters/face-animation-20261110/build-layers.py; node art-source/characters/face-animation-20261110/append-blink.cjs
Validation: npm run verify:resources; npm run typecheck; npm test; npm run build; node art-source/characters/face-animation-20261110/verify-installed.cjs; node art-source/characters/face-animation-20261110/verify-facial.cjs
