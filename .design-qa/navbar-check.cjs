const fs = require('node:fs');
const path = require('node:path');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  const pages = await fetch('http://127.0.0.1:9223/json/list').then(r => r.json());
  const socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.id) {
    const promise = pending.get(data.id); pending.delete(data.id);
    if (data.error) promise.reject(data.error); else promise.resolve(data.result);
  } });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await call('Network.enable');
  const security = require('../scripts/ui-preview-security.cjs');
  await call('Network.setCookie', { name: security.COOKIE,
    value: security.session('navbar-qa-0123456789-abcdefghijklmnopqrstuvwxyz'), url: security.ORIGIN });
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await call('Page.navigate', { url: security.ORIGIN + '/ui-preview' });
  let ready = false;
  for (let attempt = 0; attempt < 90; attempt++) {
    await pause(1000);
    ready = await evaluate(`!!document.querySelector('header button[aria-label^="Choose location:"]')`);
    if (ready) break;
  }
  if (!ready) throw new Error('Preview header did not load');
  await pause(1200);
  const checks = [];
  for (const width of [320, 360, 375, 390, 430]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
    await pause(200);
    for (const long of [false, true]) {
      const result = await evaluate(`(() => {
        const header = document.querySelector('header');
        const location = header.querySelector('button');
        const group = location.querySelector('span');
        const primary = group.children[0], secondary = group.children[1].children[0];
        primary.textContent = ${JSON.stringify(long ? 'A very long saved address heading in the selected locality' : 'Bapuji Street')};
        secondary.textContent = ${JSON.stringify(long ? 'A long supporting locality address with more city details than the navbar can show' : 'Pasupu Thota, Madhura Nagar')};
        const arrow = header.querySelector('.lucide-chevron-down').getBoundingClientRect();
        const bell = header.querySelector('.lucide-bell').getBoundingClientRect();
        const pin = header.querySelector('.lucide-map-pin').getBoundingClientRect();
        const text = secondary.getBoundingClientRect();
        const heading = primary.getBoundingClientRect();
        return { noOverflow: header.scrollWidth <= header.clientWidth && document.documentElement.scrollWidth <= innerWidth,
          arrowVisible: arrow.width === 14 && arrow.right < bell.left && arrow.left >= text.right,
          secondLine: arrow.top >= heading.bottom,
          aligned: pin.left === 16 && header.getBoundingClientRect().right - header.querySelectorAll('button')[1].getBoundingClientRect().right === 16,
          touchTarget: location.getBoundingClientRect().height >= 44,
          font: getComputedStyle(primary).fontFamily,
          background: getComputedStyle(header).backgroundColor };
      })()`);
      checks.push({ width, long, ...result });
      if (Object.entries(result).some(([key, value]) => !['font', 'background'].includes(key) && !value)) throw new Error(JSON.stringify(checks));
    }
    if (width === 390) {
      await evaluate(`(() => {const group = document.querySelector('header button > span');group.children[0].textContent='Bapuji Street';group.children[1].children[0].textContent='Pasupu Thota, Madhura Nagar';})()`);
      const screenshot = await call('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(__dirname, 'navbar-390.png'), Buffer.from(screenshot.data, 'base64'));
    }
  }
  await evaluate(`document.querySelector('header button').click()`);
  checks.push({ locationTapOpensSelection: await evaluate(`document.querySelector('header button').getAttribute('aria-expanded') === 'true'`) });
  await evaluate(`document.getElementById('main-content').scrollTop = 160`);
  await pause(350);
  checks.push({ scrolledBackground: await evaluate(`getComputedStyle(document.querySelector('header')).backgroundColor`) });
  await evaluate(`document.getElementById('main-content').scrollTop = 0`);
  await pause(350);
  checks.push({ restoredBackground: await evaluate(`getComputedStyle(document.querySelector('header')).backgroundColor`) });
  fs.writeFileSync(path.join(__dirname, 'navbar-report.json'), JSON.stringify(checks, null, 2));
  console.log(JSON.stringify(checks, null, 2));
  await call('Network.clearBrowserCookies');
  await call('Browser.close');
}
main().catch(error => { console.error(error); process.exit(1); });
