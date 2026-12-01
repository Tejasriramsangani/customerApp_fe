const fs = require('node:fs');
const {connect,pause}=require('./cdp-client.cjs');
async function main(){
 const c=await connect(9223);
 await c.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await c.call('Emulation.setSafeAreaInsetsOverride',{insets:{top:44,bottom:24,left:12,right:8}});
 await pause(400);
 const result=await c.evaluate(`(() => {
  const shell=document.getElementById('customer-mobile-shell');
  const overlay=document.createElement('div');overlay.style.cssText='position:fixed;inset:0';shell.append(overlay);
  const frame=document.querySelector('.customer-safe-frame');
  const r=shell.getBoundingClientRect(),o=overlay.getBoundingClientRect(),p=getComputedStyle(frame);
  const result={padding:[p.paddingTop,p.paddingRight,p.paddingBottom,p.paddingLeft],shell:r.toJSON(),overlay:o.toJSON(),fixedOverlayContained:o.top===r.top && o.bottom===r.bottom && o.left===r.left && o.right===r.right};overlay.remove();return result;
 })()`);
 if(result.padding.join(',')!=='44px,8px,24px,12px' || !result.fixedOverlayContained)throw new Error(JSON.stringify(result));
 await c.call('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:0,left:0,right:0}});
 fs.writeFileSync('.design-qa/system-bars-cutout-report.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));c.close();
}
main().catch(e=>{console.error(e);process.exit(1)});
