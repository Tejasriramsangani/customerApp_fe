const {connect}=require('./cdp-client.cjs');
(async()=>{const c=await connect(9223);console.log(JSON.stringify(await c.evaluate(`({url:location.href,text:document.body.innerText.slice(0,1800),scripts:[...document.scripts].map(s=>s.src).filter(Boolean).slice(0,4)})`),null,2));c.close()})().catch(e=>{console.error(e);process.exit(1)});
