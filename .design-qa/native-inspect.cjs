const {connect}=require('./cdp-client.cjs');
(async()=>{const c=await connect(9224);console.log(JSON.stringify(await c.evaluate(`({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,body:document.body.innerText.slice(0,250),shell:document.getElementById('customer-mobile-shell').getBoundingClientRect().toJSON()})`),null,2));c.close()})().catch(e=>{console.error(e);process.exit(1)});
