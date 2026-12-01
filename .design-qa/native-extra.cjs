const fs=require('node:fs'),ts=require('typescript'),{execFileSync}=require('node:child_process');
const {connect,pause}=require('./cdp-client.cjs');
const adb=(...args)=>execFileSync('C:/Users/Dell/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','emulator-5554',...args],{encoding:'utf8',windowsHide:true}).trim();
const report=[];let c;
async function main(){
 const fixtures={};new Function('exports',ts.transpileModule(fs.readFileSync('src/lib/ui-preview-data.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(fixtures);
 const transport=fixtures.createPreviewTransport();
 adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
 async function attach(){
  if(c)c.close();
  const pid=adb('shell','pidof','com.aslikaata.customer');adb('forward','tcp:9224','localabstract:webview_devtools_remote_'+pid);
  c=await connect(9224);
  c.on('Fetch.requestPaused',async({requestId,request})=>{try{
   const url=new URL(request.url);if(url.origin==='https://localhost'){await c.call('Fetch.continueRequest',{requestId});return;}
   const endpoint=url.pathname.replace(/^\/api\/v1/,'')+url.search;
   let result=url.pathname==='/health'?{success:true,data:{status:'ok'}}:endpoint==='/auth/me'?{success:true,data:{id:fixtures.previewUser.id,mobile:fixtures.previewUser.mobile}}:await transport(endpoint,{method:request.method,body:request.postData});
   await c.call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'https://localhost'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'*'}],body:Buffer.from(JSON.stringify(result)).toString('base64')});
  }catch(e){console.log('Intercept',e.message)}});
  await c.call('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'window.setInterval=()=>0'});
  await c.evaluate(`localStorage.setItem('aslikaata_onboarded','true');localStorage.setItem('aslikaata_location_set','true');localStorage.setItem('aslikaata_customer_access_token','synthetic-native-layout-qa');localStorage.setItem('aslikaata_customer_profile',${JSON.stringify(JSON.stringify(fixtures.previewUser))});localStorage.setItem('aslikaata_customer_location',${JSON.stringify(JSON.stringify({...fixtures.previewPlace,source:'manual'}))})`);
  await c.call('Page.reload',{ignoreCache:true});await c.wait(`!!document.querySelector('nav[aria-label="Main navigation"]')`);await pause(800);
 }
 async function snapshot(name){
  const layout=await c.evaluate(`({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,shell:document.getElementById('customer-mobile-shell').getBoundingClientRect().toJSON(),noOverflow:document.documentElement.scrollWidth<=innerWidth,nav:document.querySelector('nav[aria-label="Main navigation"]')?.getBoundingClientRect().toJSON()})`);
  const state=adb('shell','dumpsys','window');
  const sources=[...new Set(state.split('\n').filter(s=>/type=(statusBars|navigationBars|displayCutout|ime) frame=/.test(s)).map(s=>s.trim()))];
  adb('shell','uiautomator','dump','/sdcard/system-bars-extra.xml');
  const xml=adb('shell','cat','/sdcard/system-bars-extra.xml');
  const webviews=[...xml.matchAll(/class="android.webkit.WebView"[^>]*bounds="([^"]+)"/g)].map(m=>m[1]);
  const result={name,...layout,webviews,sources};report.push(result);
  adb('shell','screencap','-p',`/sdcard/${name}.png`);adb('pull',`/sdcard/${name}.png`,`.design-qa/${name}.png`);
  fs.writeFileSync('.design-qa/system-bars-native-extra-report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({name,width:layout.width,height:layout.height,webviews,noOverflow:layout.noOverflow}));
 }
 await attach();await snapshot('native-home-three-button');
 await c.evaluate(`document.querySelector('button[aria-label="Request a pickup"]').click()`);await pause(500);await snapshot('native-request-three-button');
 // Open a real address bottom sheet in the native content area.
 await c.evaluate(`document.querySelector('button[aria-label="Back"]').click()`);await pause(500);
 await c.evaluate(`document.querySelector('button[aria-label="Request a pickup"]').click()`);await pause(500);
 await c.evaluate(`document.querySelector('button[class*="changeAddress"]').click()`);await pause(500);await snapshot('native-address-bottom-sheet-three-button');
 adb('shell','cmd','overlay','enable-exclusive','--category','com.android.internal.systemui.navbar.gestural');await pause(2200);await attach();await snapshot('native-home-gesture-restored');
 const overlays=adb('shell','cmd','overlay','list');
 if(overlays.includes('com.android.internal.display.cutout.emulation.tall')){
  adb('shell','cmd','overlay','enable','com.android.internal.display.cutout.emulation.tall');await pause(2200);await attach();await snapshot('native-tall-cutout');
  adb('shell','cmd','overlay','disable','com.android.internal.display.cutout.emulation.tall');await pause(1500);
 }
 adb('shell','wm','size','1600x2560');adb('shell','wm','density','240');await pause(2500);await attach();await snapshot('native-tablet');
 adb('shell','wm','size','720x1280');adb('shell','wm','density','320');await pause(2500);await attach();await snapshot('native-short-phone');
 await c.evaluate(`localStorage.removeItem('aslikaata_customer_access_token');localStorage.removeItem('aslikaata_customer_profile');localStorage.removeItem('aslikaata_customer_location')`);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(c)c.close();adb('shell','wm','size','reset');adb('shell','wm','density','reset');adb('shell','cmd','overlay','disable','com.android.internal.display.cutout.emulation.tall');adb('shell','cmd','overlay','enable-exclusive','--category','com.android.internal.systemui.navbar.gestural');adb('shell','svc','wifi','enable');adb('shell','svc','data','enable')});
