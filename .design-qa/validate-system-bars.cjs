const fs=require('node:fs'),assert=require('node:assert/strict');
const primary=JSON.parse(fs.readFileSync('.design-qa/system-bars-native-report.json')).checks;
const extra=JSON.parse(fs.readFileSync('.design-qa/system-bars-native-extra-report.json'));
const verified=[];
for(const check of [...primary,...extra]){
 if(!check.sources.length || !check.webviews.length)continue;
 const sources=check.sources.map(line=>line.match(/type=(statusBars|navigationBars|ime) frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\].*visible=true/)).filter(Boolean);
 const top=Math.max(...sources.filter(m=>m[1]==='statusBars').map(m=>Number(m[5])));
 const bottom=Math.min(...sources.filter(m=>m[1]==='navigationBars' || m[1]==='ime').map(m=>Number(m[3])));
 for(const bounds of check.webviews){const m=bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);assert.ok(Number(m[2])>=top,check.name+' top system boundary');assert.ok(Number(m[4])<=bottom,check.name+' bottom/keyboard boundary');}
 assert.ok(check.noOverflow,check.name+' horizontal overflow');
 if(check.nav)assert.ok(check.nav.bottom<=check.shell.bottom+1,check.name+' bottom navigation containment');
 verified.push({name:check.name,nativeTop:top,nativeBottom:bottom,webview:check.webviews[0],pass:true});
}
const browser=JSON.parse(fs.readFileSync('.design-qa/system-bars-browser-report.json'));
assert.ok(browser.every(c=>c.noOverflow && !c.inaccessible.length));
const cutout=JSON.parse(fs.readFileSync('.design-qa/system-bars-cutout-report.json'));
assert.ok(cutout.fixedOverlayContained);
const summary={browserChecks:browser.length,nativeBoundaryChecks:verified.length,native:verified,cutoutOverlayContained:true};
fs.writeFileSync('.design-qa/system-bars-verification.json',JSON.stringify(summary,null,2));
console.log(JSON.stringify({browserChecks:browser.length,nativeBoundaryChecks:verified.length,allPassed:true}));
