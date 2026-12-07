const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('@playwright/test');

const root = path.resolve(process.argv[2] || 'build/web-mobile');
const mode = process.argv[3] || 'fixed';
const indexBytes = fs.readFileSync(path.join(root,'index.html'));
const html = indexBytes.toString('utf8');
const stylesheet = html.match(/href="\.\/(loading\/loading(?:\.[0-9a-f]{12})?\.css)"/)?.[1];
const panel = html.match(/<section id="taptap-startup"[\s\S]+?<\/section>/)?.[0];
assert(stylesheet && panel, 'Use an extracted H5 game/player directory.');
const css = fs.readFileSync(path.join(root, stylesheet));
if (mode === 'fixed') {
  const checksum = createHash('sha256').update(css).digest('hex').slice(0,12);
  assert.equal(stylesheet, 'loading/loading.' + checksum + '.css');
  assert(css.every(byte => byte < 128), 'Startup CSS must survive a wrong Content-Type charset.');
  const bom = Buffer.from([0xef,0xbb,0xbf]);
  assert(indexBytes.subarray(0,3).equals(bom), 'The HTML must declare UTF-8 before the browser decodes Chinese text.');
  for (const file of fs.readdirSync(root,{recursive:true})) {
    if (!file.endsWith('.js')) continue;
    const script = fs.readFileSync(path.join(root,file));
    assert(script.subarray(0,3).equals(bom) || script.every(byte=>byte<128),
      'Non-ASCII script missing the UTF-8 signature: '+file);
  }
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const charsets = mode === 'before' ? ['windows-1252'] : ['UTF-8', 'windows-1252', ''];
    for (const charset of charsets) {
      const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true});
      const origin = 'http://taptap-encoding.test';
      await page.route(origin + '/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/') return route.fulfill({
          contentType:'text/html; charset=utf-8',
          body:'<!doctype html><meta charset=utf-8><link rel=stylesheet href="/'+stylesheet+'">'+panel
        });
        if (url.pathname === '/'+stylesheet) return route.fulfill({
          contentType: 'text/css' + (charset ? '; charset='+charset : ''), body:css
        });
        const file = path.join(root, url.pathname);
        if (fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return route.fulfill({path:file});
        return route.fulfill({status:404});
      });
      await page.goto(origin);
      for (const [phase,pct,heading] of [
        ['home',7,'\u6b63\u5728\u4e0b\u8f7d\u2026 '],
        ['travel',62,'\u6b63\u5728\u52a0\u8f7d\u2026 '],
      ]) {
        const content = await page.evaluate(([phase,pct])=>{
          document.querySelector('#taptap-startup').dataset.phase=phase;
          const label=document.querySelector('.loading-percent');
          label.textContent=pct+'%';
          document.querySelector('progress').value=pct;
          return [getComputedStyle(label,'::before').content, label.textContent, document.querySelector('progress').value];
        },[phase,pct]);
        const shown = JSON.parse(content[0]);
        const expected = mode === 'before' ? await page.evaluate(text=>new TextDecoder('windows-1252').decode(new TextEncoder().encode(text)),heading) : heading;
        assert.deepEqual([shown,...content.slice(1)],[expected,pct+'%',pct]);
        if (process.env.TAPTAP_ENCODING_SCREENSHOTS && phase === 'home' && charset === 'windows-1252') {
          await page.screenshot({path:path.join(process.env.TAPTAP_ENCODING_SCREENSHOTS, mode+'.png')});
        }
        console.log(charset || 'no charset', phase, JSON.stringify(shown + content[1]));
      }
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error);process.exitCode=1; });
