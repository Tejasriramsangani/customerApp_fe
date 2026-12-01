const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {connect,pause}=require('./cdp-client.cjs');
const sources=[['Scrap Pickup Made Simple.png','scrap-pickup-made-simple.png'],['Bringing Back Trust with ASLI KAATA.png','bringing-back-trust.png'],['Bulk Scrap Pickup Made Simple.png','bulk-scrap-pickup-made-simple.png'],['Scrap to a Greener Tomorrow.png','scrap-to-a-greener-tomorrow.png']];
const checks=[];
async function main(){
 for(const [source,target] of sources){const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');assert.equal(hash('C:/Users/Dell/Downloads/Banners/'+source),hash('public/hero/'+target));}
 const c=await connect(9223),{call,evaluate,wait}=c;
 await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 const security=require('../scripts/ui-preview-security.cjs');
 await call('Network.enable');await call('Network.setCookie',{name:security.COOKIE,value:security.session('navbar-qa-0123456789-abcdefghijklmnopqrstuvwxyz'),url:security.ORIGIN});
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await call('Page.navigate',{url:security.ORIGIN+'/ui-preview'});
 await wait(`!!document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]')`);
 const select=async index=>{await evaluate(`document.querySelector('button[aria-label="Show promotion ${index+1}"]').click()`);await pause(400)};
 const active=()=>evaluate(`Number(document.querySelector('[aria-label="Choose promotion slide"] button[aria-current]').getAttribute('aria-label').match(/\\d+/)[0])-1`);
 for(const width of [320,360,375,390,430,768,1024]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  // Use the full available width for native-tablet layout as well as the desktop preview.
  await evaluate(`document.querySelector('[data-native]').dataset.native=${JSON.stringify(width>=768?'true':'false')}`);
  for(let index=0;index<4;index++){
   await select(index);await wait(`document.querySelector('[aria-roledescription="slide"][aria-hidden="false"] img').complete && document.querySelector('[aria-roledescription="slide"][aria-hidden="false"] img').naturalWidth>0`);
   const layout=await evaluate(`(() => {
    const section=document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]');
    const image=section.querySelector('[aria-hidden="false"] img'),r=image.getBoundingClientRect(),banner=section.firstElementChild.getBoundingClientRect();
    const pagination=section.querySelector('[aria-label="Choose promotion slide"]').getBoundingClientRect();
    return {imageOnly:section.innerText.trim()==='',noOverflow:document.documentElement.scrollWidth<=innerWidth && document.getElementById('customer-mobile-shell').scrollWidth<=document.getElementById('customer-mobile-shell').clientWidth,ratio:banner.width/banner.height,fit:getComputedStyle(image).objectFit,fullArtwork:Math.abs(r.width-banner.width)<1 && Math.abs(r.height-banner.height)<1,loaded:image.complete && image.naturalWidth>0,paginationBelow:pagination.top>=banner.bottom-1,dots:section.querySelectorAll('[aria-label="Choose promotion slide"] button').length,borderRadius:getComputedStyle(section.firstElementChild).borderRadius};
   })()`);
   assert.ok(layout.imageOnly && layout.noOverflow && layout.fullArtwork && layout.loaded && layout.paginationBelow);
   assert.equal(layout.fit,'contain');assert.equal(layout.dots,4);assert.ok(Math.abs(layout.ratio-1870/841)<0.01);
   checks.push({width,index,...layout});
  }
  if(width===390){await select(0);const image=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync('.design-qa/banner-390.png',Buffer.from(image.data,'base64'));}
 }
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await select(0);
 // Exercise the React touch handlers and the browser's possible synthetic click after a drag.
 await evaluate(`(() => {const section=document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]');const banner=section.firstElementChild;const touch=(name,x,y)=>{const e=new Event(name,{bubbles:true});Object.defineProperty(e,'changedTouches',{value:[{clientX:x,clientY:y}]});banner.dispatchEvent(e)};touch('touchstart',300,190);touch('touchend',100,190);})()`);await pause(400);
 assert.equal(await active(),1);
 await evaluate(`document.querySelector('[aria-roledescription="slide"][aria-hidden="false"] button').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}))`);await pause(200);
 assert.ok(await evaluate(`!!document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]')`));
 checks.push({swipeChangesSlide:true,swipeDoesNotNavigate:true});
 // A dominant vertical gesture scrolls the page without changing the promotion.
 await evaluate(`(() => {const banner=document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]').firstElementChild;for(const [name,x,y] of [['touchstart',100,180],['touchend',180,380]]){const e=new Event(name,{bubbles:true});Object.defineProperty(e,'changedTouches',{value:[{clientX:x,clientY:y}]});banner.dispatchEvent(e)}})()`);await pause(200);assert.equal(await active(),1);
 checks.push({verticalGesturePreservesSlide:true});
 // Blur controls and move off the carousel so its original six-second timer can run.
 await select(0);await evaluate(`document.activeElement.blur()`);await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(6400);assert.equal(await active(),1);
 checks.push({automaticRotation:true});
 await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await call('Page.reload');await wait(`!!document.querySelector('section[aria-label="ASLI KAATA pickup promotions"]')`);await select(0);await evaluate(`document.activeElement.blur()`);await pause(6400);assert.equal(await active(),0);checks.push({reducedMotionStopsRotation:true});
 await evaluate(`document.querySelector('[aria-roledescription="slide"][aria-hidden="false"] button').click()`);await pause(600);
 assert.ok(await evaluate(`document.body.innerText.includes('Request Pickup')`));checks.push({bannerOpensExistingPickupFlow:true});
 fs.writeFileSync('.design-qa/banner-report.json',JSON.stringify({originalAssetHashesMatch:true,checks},null,2));
 console.log(JSON.stringify({responsiveSlides:28,originalAssetsUnchanged:true,interactionChecks:checks.slice(28)},null,2));
 await call('Network.clearBrowserCookies');await call('Browser.close');c.close();
}
main().catch(e=>{console.error(e);process.exit(1)});
