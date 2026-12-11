const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright-core');

async function availablePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

async function run(binary, stage, variant) {
  const port = await availablePort();
  const origin = 'http://127.0.0.1:' + port;
  const data = path.join(stage, 'data-' + variant);
  fs.mkdirSync(data);
  const key = randomBytes(16).toString('hex');
  fs.writeFileSync(path.join(data, 'config5.xml'), [
    '<Config>', '<BindAddress>127.0.0.1</BindAddress>', '<Port>' + port + '</Port>',
    '<LaunchBrowser>False</LaunchBrowser>', '<AuthenticationMethod>External</AuthenticationMethod>',
    '<ApiKey>' + key + '</ApiKey>', '</Config>'
  ].join('\n'), { mode: 0o600 });

  const log = fs.openSync(path.join(stage, 'backend-' + variant + '.log'), 'w');
  const app = spawn(binary, ['-nobrowser', '-data=' + data], {
    cwd: path.dirname(binary), stdio: ['ignore', log, log]
  });
  fs.closeSync(log);
  const stopped = new Promise((resolve, reject) => {
    app.once('error', reject);
    app.once('exit', resolve);
  });
  let browser;
  try {
    const headers = { 'X-Api-Key': key };
    const deadline = Date.now() + 120000;
    let status;
    while (Date.now() < deadline && app.exitCode === null) {
      try {
        const reply = await fetch(origin + '/api/v5/system/status', { headers, signal: AbortSignal.timeout(2000) });
        if (reply.ok) { status = await reply.json(); break; }
      } catch { /* The new server is still starting. */ }
      await delay(500);
    }
    assert.equal(status?.appData, data, 'Expected the disposable Whisparr instance');
    const metadata = origin + '/api/v5/config/metadatasource';
    const current = await fetch(metadata, { headers });
    assert(current.ok, 'Could not read the initial metadata source selection');
    if (!(await current.json()).locked) {
      const selected = await fetch(metadata, {
        method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneMetadataSource: 'stashDb', movieMetadataSource: 'tmdb' })
      });
      assert(selected.ok, 'Could not complete first-run setup on the empty instance');
    }
    const executablePath = execFileSync('sh', ['-c', 'command -v google-chrome || command -v chromium || command -v chromium-browser'], { encoding: 'utf8' }).trim();
    browser = await chromium.launch({ executablePath, headless: true });
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, locale: 'en-US' });
    await page.goto(origin + '/system/backup');
    const disabled = page.getByTitle('Shown, click to hide', { exact: true });
    const enabled = page.getByTitle('Hidden, click to show', { exact: true });
    await disabled.or(enabled).waitFor();
    if (await disabled.isVisible()) await disabled.click();
    await enabled.waitFor();
    await page.getByRole('button', { name: 'Restore Backup', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Restore Backup', exact: true });
    await dialog.getByRole('button', { name: 'Cancel' }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const layout = await dialog.evaluate(element => {
      const note = element.querySelector('[class*="-additionalInfo-"]');
      const [cancel, restore] = note.parentElement.querySelectorAll('button');
      function labelOverflow(button) {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push(walker.currentNode);
        const label = nodes.find(node => node.textContent.trim() === button.textContent.trim());
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        return Math.max(0, bounds.left - text.left, text.right - bounds.right);
      }
      return {
        viewport: window.innerWidth,
        noteBottom: note.getBoundingClientRect().bottom,
        cancelTop: cancel.getBoundingClientRect().top,
        restoreTop: restore.getBoundingClientRect().top,
        overflow: [labelOverflow(cancel), labelOverflow(restore)]
      };
    });
    console.log(variant, layout);
    assert.equal(layout.viewport, 375);
    assert(Math.abs(layout.cancelTop - layout.restoreTop) < 1, 'Expected both actions on one row');
    if (variant === 'after') {
      assert(layout.noteBottom <= layout.cancelTop, 'Expected the notice above the actions');
      assert(layout.overflow.every(px => px < 1), 'Expected both action labels to fit');
    } else {
      assert(layout.noteBottom > layout.cancelTop, 'Baseline already has stacked rows');
    }
    await page.screenshot({ path: path.join(stage, 'screens', variant + '-375.png'), animations: 'disabled' });
  } finally {
    try { if (browser) await browser.close(); }
    finally {
      app.kill('SIGTERM');
      const timer = setTimeout(() => app.kill('SIGKILL'), 5000);
      try { await stopped; } finally { clearTimeout(timer); }
    }
  }
}

run(...process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
