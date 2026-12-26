// Run from the repo root with Playwright and an H.264-capable Chromium.
// Vite lets the test enter the same arrival path as the final flight lesson.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function checkReturn(browser, url, touch) {
  const width = touch ? 844 : 1280, height = touch ? 390 : 720;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
  const errors = [];
  page.setDefaultTimeout(120000); // Allow for cold WebGL shader compilation on software renderers.
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    window.__SG_TEST = true;
    localStorage.setItem('superglen.opening-seen.v1', '1');
  });
  console.log("Starting Lab test", width, url);
  await page.goto(url + '?level=test&quality=low&adaptive=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__superglen?.level === 'test' && !window.__superglen.loading);
  // Allow the first rendered frame to clear the loading overlay before focusing the canvas.
  await page.waitForFunction(() => window.__superglen.settings.frames > 1);
  for (let i = 0; i < 3 && !await page.evaluate(() => window.__superglen.started); i++) {
    if (touch) await page.touchscreen.tap(width / 2, height / 2);
    else await page.mouse.click(width / 2, height / 2);
    await page.waitForTimeout(750);
    await page.evaluate(() => window.__superglen.advance(1, false));
  }
  await page.evaluate(async () => {
    const g = window.__superglen;
    const { flow, travel } = await import('/src/world/progress.ts');
    flow.sandbox = false;
    for (let i = 1; i <= 6; i++) g.save.markChapterDone('bab' + i);
    g.save.markChapterDone('flight-training-unlocked');
    g.save.setInterlude('elang_bank');
    const video = document.querySelector('.cinematic-video');
    const read = () => {
      const q = video.getVideoPlaybackQuality();
      return { gameFrames: g.settings.frames, locked: !g.controlsEnabled, total: q.totalVideoFrames, dropped: q.droppedVideoFrames };
    };
    window.film = {};
    video.addEventListener('playing', () => {
      if (video.dataset.cin === 'elang-chaos') window.film.start ??= read();
    });
    video.addEventListener('ended', () => {
      if (video.dataset.cin === 'elang-chaos') window.film.end = read();
    }, true);
    if (!g.started) throw Error('Start gesture was not received');
    await travel(g.game, 'lab', 'labFromHangar');
    await g.advanceAsync(76, false);
  });
  console.log('Lab loaded', width);
  await page.waitForFunction(() => !!window.film.start, null, { timeout: 90000 });
  if (touch) await page.locator('.cinematic-skip').tap();
  await page.waitForFunction(() => !!window.film.end);
  const result = await page.evaluate(async () => {
    const g = window.__superglen;
    g.pause(true);
    await g.advanceAsync(4, false);
    const line = g.dialog.id, locked = !g.controlsEnabled;
    await g.advanceAsync(1200, false);
    const { x, z } = g.player;
    g.walkTo(x + 2, z);
    await g.advanceAsync(75, false);
    g.cancelWalk();
    return { ...window.film, line, locked, controls: g.controlsEnabled, level: g.level,
      distance: Math.hypot(g.player.x - x, g.player.z - z) };
  });
  console.log(width, result);
  assert(result.start.locked && result.end.locked);
  assert.equal(result.end.gameFrames, result.start.gameFrames, '3D loop running behind video');
  assert.equal(result.line, 'elang_glen_berangkat');
  assert(result.locked && result.controls && result.level === 'lab' && result.distance > 1);
  // A different cutscene nested in a level lock must leave that lock intact.
  await page.evaluate(() => {
    const g = window.__superglen;
    g.game.setControlsEnabled(false);
    window.nextFilm = g.playCinematic('forest-fire');
  });
  await page.locator('.cinematic-skip').dispatchEvent('click');
  assert(await page.evaluate(async () => {
    await window.nextFilm;
    const g = window.__superglen;
    const held = !g.controlsEnabled;
    g.game.setControlsEnabled(true);
    return held && g.controlsEnabled;
  }));
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { host: '127.0.0.1', port: 5518 }, logLevel: 'error' });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (const touch of [false, true]) await checkReturn(browser, server.resolvedUrls.local[0], touch);
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
