const fs = require('node:fs');
const { connect, pause } = require('./cdp-client.cjs');
async function main() {
 const cdp = await connect(9223), { call, evaluate, wait } = cdp;
 const security = require('../scripts/ui-preview-security.cjs');
 await call('Network.enable');
 await call('Network.setCookie', { name: security.COOKIE, value: security.session('navbar-qa-0123456789-abcdefghijklmnopqrstuvwxyz'), url: security.ORIGIN });
 await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
 await call('Page.navigate', { url: security.ORIGIN + '/ui-preview' });
 await wait(`!!document.querySelector('select[aria-label="Preview screen"]')`);
 const results = [];
 for (const [width,height] of [[320,568],[360,640],[375,667],[390,844],[430,932],[768,1024],[1024,768],[360,350]]) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  for (const screen of ['app','login','otp','personalize','onboarding','address']) {
   await evaluate(`(() => { const select = document.querySelector('select'); const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set; setter.call(select, ${JSON.stringify(screen)}); select.dispatchEvent(new Event('change',{bubbles:true})); })()`);
   await pause(700);
   const result = await evaluate(`(() => {
    const shell = document.getElementById('customer-mobile-shell'), bounds = shell.getBoundingClientRect();
    const controls = [...shell.querySelectorAll('button,input,select')].filter(el => !el.closest('aside') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    const inaccessible = controls.filter(el => {const r=el.getBoundingClientRect();if(r.bottom <= bounds.bottom + 1 && r.top >= bounds.top - 1) return false; let parent=el.parentElement; while(parent && parent!==shell){if(/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight)return false;parent=parent.parentElement;}return true;}).map(el => el.getAttribute('aria-label') || el.textContent.trim().slice(0,50));
    return { noOverflow: document.documentElement.scrollWidth <= innerWidth && shell.scrollWidth <= shell.clientWidth, inaccessible, shellHeight: bounds.height, viewport: innerHeight };
   })()`);
   results.push({width,height,screen,...result});
  }
 }
 fs.writeFileSync('.design-qa/system-bars-browser-report.json', JSON.stringify(results,null,2));
 console.log(JSON.stringify({checks:results.length,failures:results.filter(r=>!r.noOverflow || r.inaccessible.length)},null,2));
 cdp.close();
}
main().catch(error => {console.error(error);process.exit(1)});
