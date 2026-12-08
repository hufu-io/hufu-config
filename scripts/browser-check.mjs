import {writeFile,mkdir} from 'node:fs/promises';
await mkdir(new URL('../test-artifacts/',import.meta.url),{recursive:true});
const target=await (await fetch(`${process.env.CDP_URL || 'http://127.0.0.1:9228'}/json/new?about:blank`,{method:'PUT'})).json();
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const waits=new Map();const errors=[];
ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=waits.get(m.id);waits.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;waits.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
const run=async(expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const wait=async(expr)=>{for(let i=0;i<100;i++){if(await run(expr))return;await new Promise(r=>setTimeout(r,200));}throw Error('Timeout: '+expr);};
function assert(v,msg){if(!v)throw Error(msg);}
await call('Runtime.enable');await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await call('Page.navigate',{url:process.env.BASE_URL||'http://127.0.0.1:4178/'});
await wait("document.querySelector('#count')?.textContent.includes('已读取')");
console.log('LIVE',await run("({version:document.querySelector('#version').textContent,admin:document.querySelector('#admin').textContent,count:document.querySelector('#count').textContent})"));
assert(await run('document.documentElement.scrollWidth<=innerWidth'),'mobile overflow');
assert(await run("document.querySelector('#add').disabled"),'read only gating');
await writeFile(new URL('../test-artifacts/mobile.png',import.meta.url),Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
await run("document.querySelector('#rows button').click()");await wait("document.querySelector('#editor').open");
assert(await run("document.querySelectorAll('#fields input:enabled,#fields textarea:enabled').length===0"),'read only fields disabled');
await run("document.querySelector('#close-edit').click()");
// Inject only a mock wallet: never use a real key or broadcast a chain transaction.
await run(`window.__calls=[];window.__actor='flonian';window.__nativeCalls=[];window.__provider={request:async args=>{if(args.params?.request?.method!=='get_info')throw Error('Wrong RPC');return {result:{chain_id:'d4019d7d8633a337973408c6c00e5c4888933ad1b6ce10edddea8145317d8d12'}}},requestAccountsHuFu:async()=>({result:{accounts:[{accountName:window.__actor}]}}),transact:async tx=>{window.__calls.push(tx);throw Error('MOCK_WALLET_CANCELLED')}};window.HuFuJSProvider={HuFuSwitchChain:chain=>{window.__nativeCalls.push(chain);setTimeout(()=>{window.HuFu=window.__provider;window.onChainReady?.({result:true})},50)},HuFuGetChain:()=>{if(window.HuFu)window.onChainInfo?.({name:'FLON'})}};document.querySelector('#connect').click()`);
assert(await run("document.querySelector('#connect').disabled && document.querySelector('#connect').textContent==='连接中…'"),'connection feedback');
await wait("document.querySelector('#account').textContent==='flonian'");
assert(await run("window.__nativeCalls.join(',')==='FLON'"),'native FullOn preparation');
await run("document.querySelector('#rows .row-actions button:nth-child(2)').click()");await wait("document.querySelector('#editor').open");
assert(await run("document.querySelector('[name=enabled]').checked"),'numeric true flags preserved');
await run("document.querySelector('#edit-form').requestSubmit()");await wait("document.querySelector('#review').open");
assert(await run("JSON.parse(document.querySelector('#transaction').textContent).actions[0].account==='hufu.config'"),'contract target');
await run("document.querySelector('#send').click()");await wait("document.querySelector('#review-error').textContent.includes('MOCK_WALLET_CANCELLED')");
assert(await run('window.__calls.length===1'),'single wallet call');
assert(await run('window.__nativeCalls.length===1'),'signing does not reopen chain selector');
// Account switching between review and signature must reject before wallet submission.
await run("window.__actor='someone';document.querySelector('#send').click()");
await wait("document.querySelector('#review-error').textContent.includes('管理员')");
assert(await run('window.__calls.length===1'),'account switch blocked');
await run("document.querySelector('#close-review').click();document.querySelector('#close-edit').click()");
// Search, table switching, and desktop layout.
await run("document.querySelector('#search').value='NO_MATCH_123456';document.querySelector('#search').dispatchEvent(new Event('input'))");
assert(await run("document.querySelector('#rows').textContent.includes('没有匹配')"),'search empty state');
await run("document.querySelectorAll('#tabs button')[5].click()");
await wait("document.querySelector('#title').textContent==='网络节点' && document.querySelector('#count').textContent.includes('已读取')");
await call('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
assert(await run('document.documentElement.scrollWidth<=innerWidth'),'desktop overflow');
await writeFile(new URL('../test-artifacts/desktop.png',import.meta.url),Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
assert(errors.length===0,'browser errors '+JSON.stringify(errors));
console.log('PASS native-only HuFu preparation, request-only provider, connection feedback, mobile, desktop, live RPC, forms, review, cancellation, account switch');
await call('Page.close');ws.close();
