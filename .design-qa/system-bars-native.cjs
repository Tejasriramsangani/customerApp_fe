const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const { connect, pause } = require('./cdp-client.cjs');
const adbPath = 'C:/Users/Dell/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const adb = (...args) => execFileSync(adbPath, ['-s', 'emulator-5554', ...args], { encoding: 'utf8', windowsHide: true }).trim();
const report = [];
const resume = process.argv.includes('--resume');
if (resume) report.push(...JSON.parse(fs.readFileSync('.design-qa/system-bars-native-report.json')).checks);
async function main() {
 if (!resume) console.log(adb('install','-r','android/app/build/outputs/apk/debug/app-debug.apk'));
 adb('shell','am','force-stop','com.aslikaata.customer');
 adb('shell','pm','grant','com.aslikaata.customer','android.permission.POST_NOTIFICATIONS');
 adb('shell','am','start','-n','com.aslikaata.customer/.MainActivity');
 await pause(2500);
 const pid=adb('shell','pidof','com.aslikaata.customer');
 adb('forward','tcp:9224','localabstract:webview_devtools_remote_'+pid);
 const cdp = await connect(9224), {call,evaluate,wait}=cdp;
 const fixtures = {};
 new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/ui-preview-data.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(fixtures);
 const transport = fixtures.createPreviewTransport();
 let remoteRequests = 0;
 cdp.on('Fetch.requestPaused', async ({requestId,request}) => {
  try {
   const url = new URL(request.url);
   if (url.origin === 'https://localhost') {await call('Fetch.continueRequest',{requestId});return;}
   remoteRequests++;
   const endpoint = url.pathname.replace(/^\/api\/v1/, '') + url.search;
   let response;
   if (url.pathname === '/health') response={success:true,data:{status:'ok'}};
   else if (endpoint === '/auth/me') response={success:true,data:{id:fixtures.previewUser.id,mobile:fixtures.previewUser.mobile}};
   else if (/\/auth\/.*otp/.test(endpoint)) response={success:true,data:{}};
   else response=await transport(endpoint,{method:request.method,body:request.postData});
   await call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'https://localhost'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'GET,POST,PUT,PATCH,DELETE,OPTIONS'}],body:Buffer.from(JSON.stringify(response)).toString('base64')});
  } catch(error) {console.error('Mock response failed', error.message);try{await call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})}catch{}}
 });
 await call('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 await call('Network.enable');
 await call('Network.setBlockedURLs',{urls:['ws://*','wss://*']});
 const click = async text => {await evaluate(`(() => {const el=[...document.querySelectorAll('button')].find(e => e.textContent.trim() === ${JSON.stringify(text)} || e.getAttribute('aria-label') === ${JSON.stringify(text)});if(!el)throw new Error('Missing button '+${JSON.stringify(text)});el.click()})()`);await pause(800)};
 const snapshot = async name => {
   const windowState=adb('shell','dumpsys','window');
   const sources=windowState.split('\n').filter(line=>/type=(statusBars|navigationBars|ime) frame=/.test(line));
   const hierarchy=adb('shell','uiautomator','dump','/sdcard/system-bars.xml');
   const xml=adb('shell','cat','/sdcard/system-bars.xml');
   const webviews=[...xml.matchAll(/class="android.webkit.WebView"[^>]*bounds="([^"]+)"/g)].map(match=>match[1]);
   const layout=await evaluate(`(() => { const shell=document.getElementById('customer-mobile-shell');return { width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visualHeight:visualViewport.height,shell:shell.getBoundingClientRect().toJSON(),noOverflow:document.documentElement.scrollWidth<=innerWidth && shell.scrollWidth<=shell.clientWidth,body:document.body.innerText.slice(0,240)};})()`);
   report.push({name,webviews,sources:[...new Set(sources.map(s=>s.trim()))],...layout});
   adb('shell','screencap','-p',`/sdcard/${name}.png`);
   adb('pull',`/sdcard/${name}.png`,`.design-qa/${name}.png`);
   fs.writeFileSync('.design-qa/system-bars-native-report.json',JSON.stringify({remoteRequestsIntercepted:remoteRequests,checks:report},null,2));
   console.log(name,JSON.stringify({webviews,width:layout.width,height:layout.height,noOverflow:layout.noOverflow}));
 };
 const reload = async () => {await call('Page.reload',{ignoreCache:true});await pause(2500)};
 await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.setInterval = () => 0;'});
 await evaluate(`localStorage.${resume ? "setItem('aslikaata_onboarded','true')" : "removeItem('aslikaata_onboarded')"};localStorage.removeItem('aslikaata_customer_access_token');localStorage.removeItem('aslikaata_customer_refresh_token')`);
 await reload();
 if (!resume) {
 await snapshot('native-onboarding-1');
 for(let i=2;i<=5;i++) {await evaluate(`document.querySelector('button[aria-label^="Go to slide ${i}:"]').click()`);await pause(600);await snapshot('native-onboarding-'+i)}
 await click('Get Started').catch(()=>click('Continue'));
 }
 await wait(`!!document.getElementById('customer-mobile')`);
 await snapshot('native-login-gesture');
 const fullHeight = await evaluate('innerHeight');
 const hideKeyboard = async () => {if(await evaluate(`innerHeight < ${fullHeight - 50}`)){adb('shell','input','keyevent','4');await pause(700)}};
 const tapInput = async selector => {
   await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest'})`);
   await pause(300);
   const point=await evaluate(`(() => {const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,dpr:devicePixelRatio}})()`);
   const top = Number(report.find(r=>r.webviews.length).webviews[0].match(/\[\d+,(\d+)\]/)[1]);
   adb('shell','input','tap',String(Math.round(point.x*point.dpr)),String(Math.round(point.y*point.dpr+top)));
   await pause(1200);
 };
 await tapInput('#customer-mobile');
 await snapshot('native-login-keyboard');
 await hideKeyboard();
 await evaluate(`(() => {const input=document.getElementById('customer-mobile');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'9999999999');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 await click('Continue');
 await wait(`!!document.querySelector('input[aria-label="OTP digit 1"]')`);
 await tapInput('input[aria-label="OTP digit 1"]');
 await snapshot('native-otp-keyboard');
 await hideKeyboard();
 await snapshot('native-otp-gesture');
 await evaluate(`localStorage.setItem('aslikaata_onboarded','true');localStorage.setItem('aslikaata_location_set','true');localStorage.setItem('aslikaata_customer_access_token','synthetic-native-layout-qa');localStorage.setItem('aslikaata_customer_profile',${JSON.stringify(JSON.stringify(fixtures.previewUser))});localStorage.setItem('aslikaata_customer_location',${JSON.stringify(JSON.stringify({...fixtures.previewPlace,source:'manual'}))});`);
 await reload();
 await wait(`!!document.querySelector('nav[aria-label="Main navigation"]')`);
 await snapshot('native-home-gesture');
 await evaluate(`document.querySelector('button[aria-label^="Choose location:"]').click()`);await pause(800);
 await snapshot('native-location-sheet');
 await click('Back from location selection');
 for(const tab of ['Scrap Rates','My Pickups','Profile','Request a pickup']) {await click(tab);await snapshot('native-'+tab.toLowerCase().replaceAll(' ','-'));}
 // Three-button mode is changed only on this disposable emulator.
 adb('shell','cmd','overlay','enable-exclusive','--category','com.android.internal.systemui.navbar.threebutton');
 await pause(1600);
 await snapshot('native-request-three-button');
 await click('Back');
 await snapshot('native-home-three-button');
 adb('shell','cmd','overlay','enable-exclusive','--category','com.android.internal.systemui.navbar.gestural');
 await pause(1200);
 await snapshot('native-home-gesture-restored');
 await evaluate(`localStorage.removeItem('aslikaata_customer_access_token');localStorage.removeItem('aslikaata_customer_profile');localStorage.removeItem('aslikaata_customer_location')`);
 console.log('All native QA requests intercepted:',remoteRequests);
 cdp.close();
}
main().catch(error=>{console.error(error);fs.writeFileSync('.design-qa/system-bars-native-report.json',JSON.stringify({error:error.message,checks:report},null,2));process.exit(1)});
