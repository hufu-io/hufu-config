import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareProvider,selectFullOn,walletAdapter,extractAccount,extractChainId} from '../public/hufu.mjs';
import {assertChain,CHAIN_ID,preflight} from '../public/core.mjs';
test('native-only HuFu initializes FullOn before provider is injected, no load event required',async()=>{
 const events=[];const w={navigator:{userAgent:'HuFu'}};
 w.HuFuJSProvider={HuFuSwitchChain:chain=>{events.push(chain);setTimeout(()=>{w.HuFu={};w.onChainReady?.({result:true});},2);},HuFuGetChain:()=>{if(w.HuFu)w.onChainInfo?.({name:'FLON'});}};
 const p=await prepareProvider(w,{interval:1,providerAttempts:20,chainTimeout:30});
 assert.equal(p,w.HuFu);assert.deepEqual(events,['FLON']);assert.equal(w.onChainReady,undefined);assert.equal(w.onChainInfo,undefined);
});
test('native callback handlers are preserved and restored after success and timeout',async()=>{
 let callbacks=0;const prev=()=>callbacks++;const w={onChainInfo:prev,onChainReady:prev};
 await selectFullOn(w,{HuFuGetChain:()=>{w.onChainInfo({name:'FLON'});}},10);
 assert.equal(callbacks,1);assert.equal(w.onChainInfo,prev);assert.equal(w.onChainReady,prev);
 await selectFullOn(w,{HuFuGetChain:()=>new Promise(()=>{})},5);
 assert.equal(w.onChainInfo,prev);assert.equal(w.onChainReady,prev);
});
test('delayed injection works without events, and preparation is never repeated for signing',async()=>{
 let switches=0;const w={HuFu:{},HuFuJSProvider:{HuFuSwitchChain:()=>switches++}};
 assert.equal(await prepareProvider(w,{prepare:false}),w.HuFu);assert.equal(switches,0);
 const delayed={};setTimeout(()=>{delayed.HuFu={};},3);
 assert.equal(await prepareProvider(delayed,{interval:1,providerAttempts:20}),delayed.HuFu);
 await assert.rejects(prepareProvider({},{interval:1,providerAttempts:1}),/桥接尚未就绪/);
});
test('account result wrappers and JSON are normalized; unrelated values rejected',()=>{
 assert.equal(extractAccount(JSON.stringify({result:{accounts:[{accountName:'flonian'}]}})),'flonian');
 assert.equal(extractAccount([{account:'hufu.config'}]),'hufu.config');assert.equal(extractAccount({result:false}),null);
 assert.equal(extractChainId({result:{info:{chainId:'0x'+CHAIN_ID}}}),CHAIN_ID);
});
test('request-only provider supports nested RPC and preflight; no wallet.rpc required',async()=>{
 let request;const adapter=walletAdapter({request:async args=>{request=args;return {result:{chain_id:CHAIN_ID}};},requestAccountsHuFu:async()=>({data:[{name:'flonian'}]})},{settleMs:0});
 assertChain(await adapter.rpc.get_info());assert.equal(request.params.request.method,'get_info');
 const call=async method=>method==='get_info'?{chain_id:CHAIN_ID}:{rows:[{admin:'flonian',config_version:146}]};
 assert.equal(await preflight(adapter,'flonian',146,call),'flonian');
});
test('hung account and RPC reads time out; wrong or family-only networks do not pass',async()=>{
 const hang=()=>new Promise(()=>{});
 await assert.rejects(walletAdapter({requestAccountsHuFu:hang},{accountTimeout:5}).requestAccountsHuFu(),/账户选择超时/);
 await assert.rejects(walletAdapter({rpc:{get_info:hang}},{readTimeout:5}).rpc.get_info(),/查询已超时/);
 await assert.rejects(walletAdapter({request:async()=>({name:'FLON'})}).rpc.get_info(),/无法确认/);
 assert.throws(()=>assertChain({name:'FLON'}),/主网/);
 const info=await walletAdapter({rpc:{get_info:async()=>({chain_id:'a'.repeat(64)})}}).rpc.get_info();
 assert.throws(()=>assertChain(info),/主网/);
});
