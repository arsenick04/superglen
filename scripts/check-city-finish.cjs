// node scripts/check-city-finish.cjs — exercise the batches in isolation,
// using the same browser modules as the game. No saves or story state needed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { host: '127.0.0.1', port: 5524 }, logLevel: 'error' });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/fixture.html*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(server.resolvedUrls.local[0] + 'fixture.html?quality=high');
    const result = await page.evaluate(async () => {
      const { CityFinish } = await import('/src/world/kota/CityFinish.ts');
      const { TrafficLightFx } = await import('/src/world/kota/TrafficLightFx.ts');
      const { Quality } = await import('/src/core/Quality.ts');
      const meshes = [], cleanup = [];
      const before = () => {};
      const ctx = { scene: { onBeforeRender: before }, root: { add: (...m) => meshes.push(...m) }, onDispose: f => cleanup.push(f) };
      const layer = new CityFinish(ctx);
      const traffic = new TrafficLightFx(ctx);
      const [lights, spray] = meshes;
      const check = (ok, message) => { if (!ok) throw Error(message); };
      function drive(time, weather, speed, cars = 1) {
        traffic.begin(time, weather);
        for (let i = 0; i < cars; i++) traffic.car(i, 0, 0, 1, 0, 0, 1.3, -1.3, 0.75, 2, speed, 10);
        traffic.end();
      }
      drive('day', 'clear', 6);
      check(!lights.visible && !spray.visible, 'Dry daylight should have no traffic effects');
      drive('night', 'rain', 0);
      check(lights.count === 2 && !spray.visible, 'Stopped car spray');
      drive('day', 'rain', 6);
      const particles = spray.geometry.getAttribute('droplet');
      const corners = new Set();
      for (let i = 0; i < spray.geometry.drawRange.count; i++) {
        check(particles.getY(i) >= 0, 'Spray below road');
        corners.add(Math.sign(particles.getX(i)) * 2 + Math.sign(particles.getZ(i)));
      }
      check(corners.size === 4 && spray.visible, 'Missing wheel spray');
      drive('night', 'rain', 7, 100);
      check(lights.count === 24 && spray.geometry.drawRange.count === particles.count, 'Pool capacity');
      // Count offscreen renders for a fixed camera, a moving camera and a change of height.
      const matrix = lights.matrixWorld;
      const camera = { position: { x: 50, y: 2, z: -85 }, projectionMatrix: matrix, matrixWorldInverse: matrix };
      let passes = 0, target = null;
      const renderer = {
        getRenderTarget: () => target, setRenderTarget: t => { target = t; },
        getClearColor() {}, getClearAlpha() { return 1; }, setClearColor() {},
        render(scene) {
          check(target && scene.children.length === 1, 'Mirror batch');
          const geo = scene.children[0].geometry;
          check(geo.drawRange.count > 0 && geo.drawRange.count < geo.index.count, 'Mirror culling');
          passes++;
        },
      };
      const draw = () => ctx.scene.onBeforeRender(renderer, ctx.scene, camera);
      draw();
      check(!passes, 'Dry land reflection');
      layer.setMood('sunset', true);
      draw(); draw();
      check(passes === 1 && !target, 'Stationary reflection cache');
      matrix.makeTranslation(1, 0, 0);
      draw();
      check(passes === 2 && !target, 'Moving reflection');
      layer.setMood('day', false);
      camera.position.x = 34;
      camera.position.z = 12;
      draw();
      check(passes === 3 && layer.plane.value < 0, 'River plane');
      camera.position.y = -1;
      draw();
      check(passes === 3 && !layer.strength.value, 'Underwater reflection');
      const player = { flight: { isFlying: true }, velocity: { x: 7, z: 0 } };
      layer.update(player);
      check(layer.shutter.value.length() > 0, 'Fast travel shutter');
      player.flight.isFlying = false;
      layer.update(player);
      check(!layer.shutter.value.length(), 'Walking shutter');
      Quality.cheapMaterials = true;
      drive('night', 'rain', 6);
      check(!lights.visible && !spray.visible, 'TV fallback');
      let freed = 0;
      for (const resource of [lights, lights.geometry, lights.material, spray.geometry, spray.material, layer.grain.value]) {
        resource.addEventListener('dispose', () => freed++);
      }
      cleanup.forEach(f => f());
      check(freed === 6 && ctx.scene.onBeforeRender === before, 'Level teardown');
      return { corners: corners.size, passes, freed };
    });
    assert.deepEqual(errors, []);
    console.log('City effects OK', result);
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
