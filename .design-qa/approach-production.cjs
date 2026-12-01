const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const {connect,pause}=require('./cdp-client.cjs');
async function main(){
 const c=await connect(9223),{call,evaluate,wait}=c,errors=[];
 await call('Runtime.enable');c.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.exception?.description||e.exceptionDetails.text));
 const f={};new Function('exports',ts.transpileModule(fs.readFileSync('src/lib/ui-preview-data.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(f);
 const transport=f.createPreviewTransport();
 c.on('Fetch.requestPaused',async({requestId,request})=>{try{
  const url=new URL(request.url);if(url.origin==='http://127.0.0.1:3005'){await call('Fetch.continueRequest',{requestId});return;}
  const endpoint=url.pathname.replace(/^\/api\/v1/,'')+url.search;
  const result=url.pathname==='/health'?{success:true,data:{status:'ok'}}:endpoint==='/auth/me'?{success:true,data:{id:f.previewUser.id,mobile:f.previewUser.mobile}}:await transport(endpoint,{method:request.method,body:request.postData});
  await call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'http://127.0.0.1:3005'},{name:'Access-Control-Allow-Headers',value:'*'},{name:'Access-Control-Allow-Methods',value:'*'}],body:Buffer.from(JSON.stringify(result)).toString('base64')});
 }catch(error){console.error(error.message)}});
 await call('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 await call('Network.enable');await call('Network.setBlockedURLs',{urls:['ws://*','wss://*']});
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:true});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('aslikaata_onboarded','true');localStorage.setItem('aslikaata_location_set','true');localStorage.setItem('aslikaata_customer_access_token','synthetic-production-layout-qa');localStorage.setItem('aslikaata_customer_profile',${JSON.stringify(JSON.stringify(f.previewUser))});localStorage.setItem('aslikaata_customer_location',${JSON.stringify(JSON.stringify({...f.previewPlace,source:'manual'}))})`});
 await call('Page.navigate',{url:'http://127.0.0.1:3005/'});
 await wait(`document.readyState === 'complete'`);
 await evaluate(`localStorage.setItem('aslikaata_onboarded','true');localStorage.setItem('aslikaata_location_set','true');localStorage.setItem('aslikaata_customer_access_token','synthetic-production-layout-qa');localStorage.setItem('aslikaata_customer_profile',${JSON.stringify(JSON.stringify(f.previewUser))});localStorage.setItem('aslikaata_customer_location',${JSON.stringify(JSON.stringify({...f.previewPlace,source:'manual'}))})`);
 await call('Page.reload',{ignoreCache:true});
 await wait(`!!document.querySelector('ol[aria-label="Scrap selling steps"]')`);
 await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').closest('section').scrollIntoView({block:'start'})`);await pause(700);
 await wait(`[...document.querySelectorAll('ol[aria-label="Scrap selling steps"] img')].every(i=>i.complete && i.naturalWidth)`);
 for(let i=0;i<3;i++){await evaluate(`document.querySelector('[aria-label="Next step"]').click()`);await pause(650)}
 assert.ok(await evaluate(`document.querySelector('[aria-label="Next step"]').disabled`));
 assert.equal(await evaluate(`document.querySelector('li[aria-current="step"] h3').textContent`),'Instant Payment');
 for(let i=0;i<3;i++){await evaluate(`document.querySelector('[aria-label="Previous step"]').click()`);await pause(650)}
 assert.ok(await evaluate(`document.querySelector('[aria-label="Previous step"]').disabled`));
 assert.equal(await evaluate(`document.querySelectorAll('ol[aria-label="Scrap selling steps"] li').length`),4);
 // Both homepage placements use the same section: no pickup, then an active pickup fixture.
 const sequence=await evaluate(`[...document.querySelector('#main-content > div').children].map(e=>e.textContent.slice(0,70))`);
 assert.ok(!await evaluate(`document.body.innerText.includes('Together For A Greener Tomorrow') || document.body.innerText.includes('Test Login (Phase 3)')`));
 const shot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync('.design-qa/approach-production-390.png',Buffer.from(shot.data,'base64'));
 assert.deepEqual(errors,[]);
 fs.writeFileSync('.design-qa/approach-production-report.json',JSON.stringify({productionPassed:true,noRuntimeErrors:true,sequence},null,2));
 console.log(JSON.stringify({productionPassed:true,noRuntimeErrors:true,arrowsAndBoundaries:true}));
 await evaluate('localStorage.clear()');await call('Browser.close');c.close();
}
main().catch(e=>{console.error(e);process.exit(1)});
