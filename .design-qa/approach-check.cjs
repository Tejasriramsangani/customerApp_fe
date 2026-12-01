const fs=require('node:fs'),assert=require('node:assert/strict');
const {connect,pause}=require('./cdp-client.cjs');
const expected=[['Schedule Pickup','Choose a time slot and book a doorstep pickup for your scrap.'],['Accurate Weighing','We weigh your scrap on a digital scale at your doorstep.'],['Get Best Value','Get a fair and transparent price for your scrap.'],['Instant Payment','Receive your payment instantly and securely.']];
const checks=[];
async function main(){
 const c=await connect(9223),{call,evaluate,wait}=c;
 const security=require('../scripts/ui-preview-security.cjs');
 await call('Network.enable');await call('Network.setCookie',{name:security.COOKIE,value:security.session('navbar-qa-0123456789-abcdefghijklmnopqrstuvwxyz'),url:security.ORIGIN});
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:true});
 await call('Page.navigate',{url:security.ORIGIN+'/ui-preview'});
 await wait(`!!document.querySelector('ol[aria-label="Scrap selling steps"]')`);
 await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').closest('section').scrollIntoView({block:'start'})`);
 await wait(`[...document.querySelectorAll('ol[aria-label="Scrap selling steps"] img')].every(i=>i.complete && i.naturalWidth)`);
 for(const width of [320,360,375,390,430,768,1067,1774]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:width>=1400?1200:1000,deviceScaleFactor:1,mobile:true});
  await evaluate(`document.querySelector('[data-native]').dataset.native=${JSON.stringify(width>=768?'true':'false')}`);
  await pause(300);
  await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').scrollTo({left:0,behavior:'instant'})`);await pause(150);
  await wait(`Array.from(document.querySelectorAll('ol[aria-label="Scrap selling steps"] img')).every(i=>i.complete && i.naturalWidth>0)`);
  const layout=await evaluate(`(() => {
   const list=document.querySelector('ol[aria-label="Scrap selling steps"]'),section=list.closest('section'),cards=[...list.children],r=list.getBoundingClientRect();
   return { text:cards.map(card=>[card.querySelector('h3').textContent,card.querySelector('p').textContent]),
    noOverflow:document.documentElement.scrollWidth<=innerWidth && document.getElementById('customer-mobile-shell').scrollWidth<=document.getElementById('customer-mobile-shell').clientWidth,
    equalHeights:cards.every(card=>Math.abs(card.getBoundingClientRect().height-cards[0].getBoundingClientRect().height)<1),
    clearText:cards.every(card=>card.querySelector('p').getBoundingClientRect().bottom<=card.querySelector('[class*="illustration"]').getBoundingClientRect().top),
    artLoaded:cards.every(card=>{const i=card.querySelector('img');return i.complete && i.naturalWidth && getComputedStyle(i).objectFit==='contain'}),
    ribbonsVisible:cards.every(card=>card.querySelector('[class*="ribbon"]').getBoundingClientRect().top>=r.top),
    ribbonText:cards.map(card=>card.querySelector('[class*="ribbon"]').textContent),
    visibleCards:cards.filter(card=>{const b=card.getBoundingClientRect();return b.left>=r.left-1 && b.right<=r.right+1}).length,
    nextPreview:cards[1].getBoundingClientRect().left<r.right,
    listWidth:list.clientWidth,cardWidth:cards[0].getBoundingClientRect().width,
    scrollable:list.scrollWidth>list.clientWidth+1,
    previousDisabled:section.querySelector('[aria-label="Previous step"]').disabled,
    nextDisabled:section.querySelector('[aria-label="Next step"]').disabled,
    sectionBackground:getComputedStyle(section).backgroundColor,
    heading:section.querySelector('h2').textContent,subtitle:section.querySelector('p').textContent };
  })()`);
  checks.push({width,...layout});
  assert.deepEqual(layout.text,expected);assert.deepEqual(layout.ribbonText,['01','02','03','04']);
  assert.ok(layout.noOverflow && layout.equalHeights && layout.clearText && layout.artLoaded && layout.ribbonsVisible,JSON.stringify({width,layout}));
  assert.ok(layout.previousDisabled);assert.equal(layout.nextDisabled,!layout.scrollable);
  if(width<620){assert.equal(layout.visibleCards,1);assert.ok(layout.nextPreview);assert.ok(layout.cardWidth/layout.listWidth>0.84 && layout.cardWidth/layout.listWidth<0.88)}
  if(width>=960)assert.equal(layout.visibleCards,4);
  if(layout.scrollable){
   const before=await evaluate(`(() => {const l=document.querySelector('ol[aria-label="Scrap selling steps"]');return l.children[1].offsetLeft-l.children[0].offsetLeft})()`);
   await evaluate(`document.querySelector('[aria-label="Next step"]').click()`);await pause(700);
   const after=await evaluate(`(() => {const l=document.querySelector('ol[aria-label="Scrap selling steps"]');return {left:l.scrollLeft,index:[...l.children].findIndex(x=>x.getAttribute('aria-current')==='step')}})()`);
   assert.ok(Math.abs(after.left-before)<2,JSON.stringify({width,before,after}));assert.equal(after.index,1);
   await evaluate(`document.querySelector('[aria-label="Previous step"]').click()`);await pause(700);assert.ok(await evaluate(`document.querySelector('[aria-label="Previous step"]').disabled`));
   await evaluate(`(() => {const l=document.querySelector('ol[aria-label="Scrap selling steps"]');l.scrollTo({left:l.scrollWidth,behavior:'instant'})})()`);await pause(250);assert.ok(await evaluate(`document.querySelector('[aria-label="Next step"]').disabled`));
   await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').scrollTo({left:0,behavior:'instant'})`);await pause(200);
  }
  if(width===390 || width===1774){
   await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').closest('section').scrollIntoView({block:'start'})`);await pause(150);
   const rect=await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').closest('section').getBoundingClientRect().toJSON()`);
   const shot=await call('Page.captureScreenshot',{format:'png',clip:{x:rect.x,y:rect.y,width:rect.width,height:rect.height,scale:1}});
   fs.writeFileSync('.design-qa/approach-'+width+'.png',Buffer.from(shot.data,'base64'));
  }
 }
 // Native scroll gestures update the same active-card state as the arrow controls.
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:true});
 await evaluate(`document.querySelector('[data-native]').dataset.native='false'`);await pause(300);
 await evaluate(`(() => {const l=document.querySelector('ol[aria-label="Scrap selling steps"]');l.scrollTo({left:l.children[2].offsetLeft-l.children[0].offsetLeft,behavior:'instant'})})()`);await pause(300);
 assert.equal(await evaluate(`document.querySelector('li[aria-current="step"] h3').textContent`),'Get Best Value');
 await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').scrollTo({left:0,behavior:'instant'});document.querySelector('ol[aria-label="Scrap selling steps"]').closest('section').scrollIntoView({block:'start'})`);await pause(300);
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 const r=await evaluate(`document.querySelector('ol[aria-label="Scrap selling steps"]').getBoundingClientRect().toJSON()`);
 const point={x:r.x+r.width*.85,y:r.y+150};
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 for(let i=1;i<=6;i++){await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x-r.width*.6*i/6,y:point.y}]});await pause(40)}
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(900);
 assert.equal(await evaluate(`document.querySelector('li[aria-current="step"] h3').textContent`),'Accurate Weighing');
 fs.writeFileSync('.design-qa/approach-report.json',JSON.stringify({checks,scrollTracksActiveCard:true,touchSwipe:true},null,2));console.log(JSON.stringify({widths:checks.length,allPassed:true,scrollTracksActiveCard:true,touchSwipe:true}));
 c.close();
}
main().catch(e=>{fs.writeFileSync('.design-qa/approach-report.json',JSON.stringify({checks,error:e.message},null,2));console.error(e);process.exit(1)});
