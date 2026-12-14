// Rebuild the served game after source changes. Builds are serialized and changes
// arriving during a build schedule another pass.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
let timer, running = false, dirty = false;
function schedule() {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(build, 5000);
}
function build() {
  if (running || !dirty) return;
  try {
    const query = "Get-CimInstance Win32_Process -Filter \"Name='CocosCreator.exe'\" | Where-Object { $_.CommandLine -like '*--build*' -and $_.CommandLine -like '*E:\\game\\Project*' } | Select-Object -ExpandProperty ProcessId";
    if (execFileSync('powershell.exe', ['-NoProfile', '-Command', query], { encoding: 'utf8', windowsHide: true }).trim()) {
      timer = setTimeout(build, 15000); return;
    }
  } catch (err) { console.error('Cannot check build activity:', err); timer = setTimeout(build, 15000); return; }
  dirty = false;
  running = true;
  console.log(`${new Date().toISOString()} source changed; building`);
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'build.ps1')], { cwd: root, stdio: 'inherit', windowsHide: true });
  child.on('error', err => { console.error(err); running = false; if (dirty) schedule(); });
  child.on('exit', code => {
    running = false;
    console.log(`${new Date().toISOString()} build ${code === 0 ? 'complete' : `failed (${code})`}`);
    if (dirty) schedule();
  });
}
for (const name of ['assets', 'settings']) {
  const dir = path.join(root, name);
  if (fs.existsSync(dir)) fs.watch(dir, { recursive: true }, schedule).on('error', err => console.error(`Watch error for ${dir}:`, err));
}
console.log(`${new Date().toISOString()} watching game source`);

