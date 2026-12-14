"""Build the WeChat code ZIP and its matching IIS remote resources from player assets."""
import argparse
import importlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile
from PIL import Image, ImageDraw, ImageFont

mobile = importlib.import_module('mobile-release')


def install_boot_hud(project, dest):
    """Use a packaged bitmap HUD before Cocos has a canvas font renderer."""
    splash = dest / 'first-screen.js'
    source = splash.read_text(encoding='utf-8')
    for before, after in (
        ('let bootArtReady = false;', 'let bootArtReady = false;\nlet hudTexture, hudQuad, hudProgram;\nlet hudRow = -1, hudWidth = 0, hudHeight = 0;'),
        ('function draw() {', r"""function loadBootHud() {
    return new Promise(resolve => {
        const atlas = new Image();
        let pending = true;
        const timer = setTimeout(() => { pending = false; resolve(); }, 1200);
        atlas.onload = () => {
            if (!pending) return;
            pending = false;
            clearTimeout(timer);
            try {
                hudTexture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, hudTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
            } catch (err) {
                if (hudTexture) gl.deleteTexture(hudTexture);
                hudTexture = null;
                console.warn('[boot HUD] Could not load local atlas', err);
            }
            resolve();
        };
        atlas.onerror = () => { clearTimeout(timer); resolve(); };
        atlas.src = 'boot-hud.png';
    });
}

function drawBootHud() {
    if (!hudTexture || !hudProgram || !hudQuad) return;
    const row = progress >= .99 ? 4 : progress >= .59 ? 3 : progress >= .39 ? 2 : progress >= .19 ? 1 : 0;
    const w = canvas.width, h = canvas.height;
    if (row !== hudRow || w !== hudWidth || h !== hudHeight) {
        hudRow = row; hudWidth = w; hudHeight = h;
        const scale = Math.min(w / 720, h / 1280);
        const x = 640 * scale / w, y = -.808, halfH = 180 * scale / h;
        const top = (row * 180 + .5) / 900, bottom = ((row + 1) * 180 - .5) / 900;
        gl.bindBuffer(gl.ARRAY_BUFFER, hudQuad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            x, y + halfH, 1, top, x, y - halfH, 1, bottom,
           -x, y + halfH, 0, top,-x, y - halfH, 0, bottom,
        ]), gl.DYNAMIC_DRAW);
    }
    drawTexture(gl, hudProgram, hudTexture, hudQuad, 4);
}

function draw() {"""),
        ('bootArtReady && drawProgressBar(gl, programProgress, vertexBufferProgress, 3, progress, progressBarColor, progressBackground);',
         'drawBootHud();'),
        ('        gl.deleteProgram(programProgress);', '        gl.deleteProgram(programProgress);\n        if (hudQuad) gl.deleteBuffer(hudQuad);\n        if (hudProgram) gl.deleteProgram(hudProgram);\n        if (hudTexture) gl.deleteTexture(hudTexture);\n        hudQuad = hudProgram = hudTexture = null;'),
        ('    programProgress = initShaders(VS_PROGRESSBAR, FS_PROGRESSBAR);',
         '    hudProgram = initShaders(VS_LOGO, FS_LOGO);\n    hudQuad = gl.createBuffer();'),
        ('    return Promise.all([', '    return Promise.all([\n        loadBootHud(),'),
    ):
        if source.count(before) != 1:
            raise RuntimeError('Unexpected bootstrap HUD template: ' + before)
        source = source.replace(before, after, 1)
    splash.write_text(source, encoding='utf-8')

    font_file = next((dest / 'remote/resources/native').rglob('detail-bold.ttf'), None)
    if font_file is None:  # Also supports repackaging an already built code-only directory.
        font_file = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts/msyhbd.ttc'
    title_font = ImageFont.truetype(str(font_file), 32)
    hint_font = ImageFont.truetype(str(font_file), 23)
    atlas = Image.new('RGBA',(640,900))
    draw = ImageDraw.Draw(atlas)
    for row, (number, hint) in enumerate(((0, '正在启动游戏…'), (4, '正在加载游戏模块…'),
                                           (8, '正在初始化游戏…'), (12, '正在准备界面…'),
                                           (16, '正在加载游戏资源…'))):
        y = row * 180
        for caption, cy, font in ((f'正在加载… {number}%', 36, title_font), (hint, 142, hint_font)):
            draw.text((320,y+cy), caption, anchor='mm', font=font,
                      fill='#fff0cb', stroke_width=2, stroke_fill='#301a0d')
        draw.rounded_rectangle((20,y+70,619,y+109), radius=19, fill='#eeb25e')
        draw.rounded_rectangle((24,y+74,615,y+105), radius=15, fill='#37241d')
        if number:
            fill = max(1, int(588*number/100))
            draw.rounded_rectangle((26,y+77,26+fill,y+102), radius=12, fill='#2197f0')
            draw.rounded_rectangle((27,y+78,25+fill,y+85), radius=4, fill='#53deff')
    atlas.save(dest / 'boot-hud.png', optimize=True)


def install_loading_art(project, dest):
    """Replace the platform bootstrap splash and share the two shipped H5 posters."""
    splash = dest / 'first-screen.js'
    source = splash.read_text(encoding='utf-8')
    for original, replacement in (
        ('let useCustomBg = false;', 'let useCustomBg = true;'),
        ('let useLogo = true;', 'let useLogo = false;'),
        ('let useDefaultLogo = true;', 'let useDefaultLogo = false;'),
        ("let bgName = 'background.png';", "let bgName = 'boot-cover.jpg';\nlet bootArtReady = false;"),
        ('let fitWidth = true;', 'let fitWidth = false;'),
        ('let fitHeight = true;', 'let fitHeight = false;'),
        ('    gl_FragColor = texture2D(u_Sampler, texCoord);',
         '''    vec4 art = texture2D(u_Sampler, texCoord);
    // Hide the sample progress printed on the poster until the real HUD mounts.
    float footer = smoothstep(0.815, 0.847, texCoord.y);
    gl_FragColor = mix(art, vec4(0.102, 0.196, 0.212, 1.0), footer);'''),
        ('    useCustomBg && drawTexture(gl, programBg, bgTexture, bgVertexBuffer, 4);',
         '    bootArtReady && drawTexture(gl, programBg, bgTexture, bgVertexBuffer, 4);'),
        ('    drawProgressBar(gl, programProgress, vertexBufferProgress, 3, progress, progressBarColor, progressBackground);',
         '    bootArtReady && drawProgressBar(gl, programProgress, vertexBufferProgress, 3, progress, progressBarColor, progressBackground);'),
        ('    gl.clearColor(bgColor[0], bgColor[1], bgColor[2], bgColor[3]);',
         '    gl.clearColor(0.102, 0.196, 0.212, 1);'),
        ('        bg = new Image();\n        bg.premultiplyAlpha = false;\n        bg.onload = function() {\n            resolve(bg);\n        };\n        bg.onerror = function(err) {\n            reject(err);\n        };',
         '''        bg = new Image();
        bg.premultiplyAlpha = false;
        const timer = setTimeout(() => reject(new Error('Boot cover timed out')), 1800);
        bg.onload = function() {
            clearTimeout(timer);
            if (bg.width > 0 && bg.height > 0) resolve(bg);
            else reject(new Error('Boot cover has no image dimensions'));
        };
        bg.onerror = function(err) {
            clearTimeout(timer);
            reject(err);
        };'''),
        ('            updateBgVertexBuffer();\n            updateBgTexture();\n        })',
         '''            updateBgVertexBuffer();
            updateBgTexture();
            bootArtReady = true;
        }).catch((err) => {
            console.warn('[boot cover] Could not load packaged artwork', err);
        })'''),
    ):
        if source.count(original) != 1:
            raise RuntimeError('Unexpected WeChat splash template: '+original)
        source = source.replace(original, replacement, 1)
    splash.write_text(source, encoding='utf-8')
    # The native first-screen decoder runs before Cocos. Keep this image a plain
    # baseline JPEG at the package root; the packaged posters use the verified mobile JPEG files.
    with Image.open(project / 'web/loading/home.webp') as cover:
        cover.convert('RGB').save(dest / 'boot-cover.jpg', 'JPEG', quality=88, optimize=True, progressive=False)
    install_boot_hud(project, dest)
    target = dest / 'xiaodao-loading'
    target.mkdir(exist_ok=True)
    host = project / 'web/wechat'
    for name in ('home.jpg', 'travel.jpg'):
        shutil.copy2(host / 'xiaodao-loading' / name, target / name)
    shutil.copy2(host / 'xd-loading-bold.ttf', dest / 'xd-loading-bold.ttf')
    shutil.copytree(host / 'ui-fonts', dest / 'ui-fonts')
    config = mobile.read(dest/'game.json')
    config.setdefault('subpackages', []).append({'name':'ui-fonts','root':'ui-fonts'})
    mobile.write_json(dest/'game.json',config)


def build(output, editor, client_version=None):
    project = mobile.PROJECT
    mobile.STAGE = project / 'temp/wechat-player'
    stage = mobile.STAGE
    with mobile.build_lock():
        mobile.stage(wechat=True)
        if client_version is not None:
            online = stage / 'assets/scripts/core/ProtocolV2.ts'
            source, count = re.subn(r"(?<=RELEASE=')[\d.]+(?=';)", client_version,
                                    online.read_text(encoding='utf-8'))
            if count != 1:
                raise RuntimeError('Could not set the version on the staged WeChat client')
            online.write_text(source, encoding='utf-8')
        shutil.copytree(project / 'build-templates/wechatgame', stage / 'build-templates/wechatgame', dirs_exist_ok=True)
        config = mobile.read(project / 'build-config.wechatgame.json')
        config['buildPath'] = (output / 'build').as_posix()
        dest = output / 'build' / config['outputName']
        if dest.exists():
            raise FileExistsError('Choose a fresh output directory to avoid stale build artifacts')
        config_file = stage / 'build-config.wechatgame.json'
        mobile.write_json(config_file, config)
        output.mkdir(parents=True, exist_ok=True)
        with (output / 'creator.log').open('wb') as log:
            code = subprocess.run([editor, '--no-sandbox', '--project', stage, '--build', 'configPath='+str(config_file)],
                                  cwd=stage, stdout=log, stderr=subprocess.STDOUT,
                                  creationflags=subprocess.CREATE_NO_WINDOW).returncode
        if code != 36:
            raise RuntimeError(f'Creator exit {code}, see {output / "creator.log"}')
        install_loading_art(project, dest)

        # Install the layout tables associated with the compacted images before scene startup.
        entry = dest / 'game.js'
        source = entry.read_text(encoding='utf-8')
        adapter = re.compile(r"(require\('./web-adapter(?:\.[\da-f]+)?\.js'\);)")
        tables = {'__uiTextureLayouts': mobile.read(mobile.UI_LAYOUTS_FILE),
                  '__combatSheets': mobile.read(stage / 'combat-sheets.json')}
        script = 'Object.assign(window,'+json.dumps(tables, separators=(',', ':'))+');'
        source, count = adapter.subn(lambda match: match[1]+'\n'+script, source)
        if count != 1:
            raise RuntimeError('WeChat entry adapter not found')
        bootstrap = (project / 'web/wechat/bootstrap.js').read_text(encoding='utf-8')
        source = adapter.sub(lambda m: m[1]+'\n'+bootstrap, source, count=1)
        assert source.count('return firstScreen.end()')==1
        source = source.replace('return firstScreen.end()', 'return xdUiFonts.then(() => firstScreen.end())')
        entry.write_text(source, encoding='utf-8')

        settings = mobile.read(next((dest/'src').glob('settings*.json')))['assets']
        assert settings['remoteBundles'] == ['resources'] and settings['server'] == config['server']
        bundle = dest / 'remote/resources' / ('config.'+settings['bundleVers']['resources']+'.json')
        paths = {row[0] for row in mobile.read(bundle)['paths'].values()}
        catalog = mobile.read(stage/'assets/resources/data/map-catalog.json')
        assert {p for p in paths if p.startswith('data/maps/')} == {row['resource'] for row in catalog['maps']}
        for row in catalog['maps']:
            scene = mobile.read(stage/'assets/resources'/ (row['resource']+'.json'))['scene']
            textures = {c['texture'] for c in scene['floorChunks']}
            for prop in scene['props']:
                asset = scene['assets'][prop['assetId']]
                textures.add((asset.get('animation') or asset)['texture'])
            assert all(path+'/spriteFrame' in paths for path in textures), row['id']
        version = re.search(r"RELEASE='([\d.]+)'", (stage/'assets/scripts/core/ProtocolV2.ts').read_text(encoding='utf-8'))[1]
        main = dest / 'assets/main' / ('index.'+settings['bundleVers']['main']+'.js')
        assert version in main.read_text(encoding='utf-8')
        packages = output / 'packages'
        packages.mkdir(exist_ok=True)
        for remote, label in [(False, 'WeChat'), (True, 'WeChat-Remote')]:
            archive = packages / f'Xiaodao-{label}-v{version}.zip'
            with ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=6) as z:
                for file in sorted(dest.rglob('*')):
                    rel = file.relative_to(dest)
                    if file.is_file() and (rel.parts[0]=='remote') == remote:
                        z.write(file, Path('wechatgame') / rel if remote else rel)
            with ZipFile(archive) as z:
                assert z.testzip() is None
                if not remote:
                    assert {'boot-cover.jpg', 'boot-hud.png', 'xiaodao-loading/home.jpg', 'xiaodao-loading/travel.jpg', 'ui-fonts/ui-bold.ttf'} <= set(z.namelist())
                print(f'{archive.name}: {len(z.infolist())} files, {archive.stat().st_size} bytes', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--client-version', type=str)
    parser.add_argument('--editor', default=os.environ.get('COCOS_CREATOR', 'E:/CocosEditors/Creator/3.8.8/CocosCreator.exe'))
    args = parser.parse_args()
    if args.client_version and not re.fullmatch(r'\d+\.\d+\.\d+', args.client_version):
        parser.error('--client-version must be a three-part numeric version')
    build(args.output.resolve(), args.editor, args.client_version)
