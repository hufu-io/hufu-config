// Native preparation follows numguess/webui/src/lib/hufu.ts.
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function withTimeout(task, ms, text) {
 let timer;
 try { return await Promise.race([Promise.resolve().then(task), new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(text)),ms);})]); }
 finally { clearTimeout(timer); }
}
function parsed(value) { if(typeof value!=='string')return value;try{return JSON.parse(value);}catch{return value;} }
export function extractAccount(value,depth=0) {
 value=parsed(value);if(!value||depth>4)return null;
 if(typeof value==='string')return /^[a-z1-5.]{1,12}$/.test(value)?value:null;
 if(Array.isArray(value)){for(const item of value){const found=extractAccount(item,depth+1);if(found)return found;}return null;}
 if(typeof value!=='object')return null;
 for(const key of ['account','accountName','name'])if(typeof value[key]==='string'&&/^[a-z1-5.]{1,12}$/.test(value[key]))return value[key];
 for(const key of ['selectedAccount','currentAccount','accounts','data','result']){const found=extractAccount(value[key],depth+1);if(found)return found;}return null;
}
export function extractChainId(value,depth=0) {
 value=parsed(value);if(depth>4||!value)return null;
 if(typeof value==='string')return /^(?:0x)?[0-9a-f]{64}$/i.test(value)?value.toLowerCase().replace(/^0x/,''):null;
 if(typeof value!=='object')return null;
 for(const key of ['chain_id','chainId','id','network','chain','info','data','result']){const id=extractChainId(value[key],depth+1);if(id)return id;}return null;
}
export function isFullOn(value) {value=parsed(value);return ['FLON','FULLON'].includes(String(value?.name||value?.chain||value).toUpperCase());}
export async function selectFullOn(win,bridge,ms=5000) {
 const previousReady=win.onChainReady,previousInfo=win.onChainInfo;
 let finish,timer,settled=false;
 const ready=new Promise(resolve=>{finish=()=>{if(!settled){settled=true;resolve();}};});
 const accept=value=>{if(isFullOn(value))finish();};
 const invoke=(name,...args)=>{if(typeof bridge[name]==='function')Promise.resolve().then(()=>bridge[name](...args)).then(accept).catch(()=>{});};
 win.onChainInfo=value=>{try{if(typeof previousInfo==='function')previousInfo(value);}finally{accept(value);}};
 win.onChainReady=value=>{try{if(typeof previousReady==='function')previousReady(value);}finally{if(!settled)invoke('HuFuGetChain');}};
 try {timer=setTimeout(finish,ms);invoke('HuFuSwitchChain','FLON');invoke('HuFuGetChain');await ready;}
 finally {clearTimeout(timer);win.onChainReady=previousReady;win.onChainInfo=previousInfo;}
}
export async function prepareProvider(win=window,{prepare=true,interval=100,bridgeAttempts=30,providerAttempts=50,chainTimeout=5000}={}) {
 // A provider may be injected without emitting flonChainLoaded, or only after
 // HuFuGetChain / HuFuSwitchChain has initialized the native FLON handler.
 if(prepare){
  const nativeApp=Boolean(win.HuFuJSProvider)||/hufu/i.test(win.navigator?.userAgent||'');
  if(nativeApp){
   for(let n=0;n<bridgeAttempts&&!win.HuFuJSProvider;n++)await pause(interval);
   if(win.HuFuJSProvider)await selectFullOn(win,win.HuFuJSProvider,chainTimeout);
  }
 }
 for(let n=0;n<providerAttempts;n++){if(win.HuFu)return win.HuFu;await pause(interval);}
 throw new Error('HuFu 钱包桥接尚未就绪。请在 HuFu 中打开此页，选择 FullOn 主网账户后重试。');
}
export function walletAdapter(provider,{readTimeout=5000,accountTimeout=30000,settleMs=400}={}) {
 return {
  async requestAccountsHuFu(){
   const result=await withTimeout(()=>provider.requestAccountsHuFu(),accountTimeout,'HuFu 账户选择超时，请完成或关闭钱包选择窗口后重试。');
   await pause(settleMs);
   const account=extractAccount(result);
   if(!account)throw new Error('HuFu 未返回 FullOn 账户，请重新选择钱包。');
   return [{account}];
  },
  rpc:{async get_info(){
   const readers=[];
   if(typeof provider.request==='function')readers.push(()=>provider.request({method:'rpc',params:{request:{method:'get_info',params:[]}}}));
   if(typeof provider.rpc?.get_info==='function')readers.push(()=>provider.rpc.get_info());
   for(const key of ['getInfo','getChainId','getChainID'])if(typeof provider[key]==='function')readers.push(()=>provider[key]());
   if(!readers.length)throw new Error('HuFu 未提供网络查询接口，请更新 HuFu 后重试。');
   try {
    return await Promise.any(readers.map(read=>withTimeout(async()=>{
     const value=await read(),chain_id=extractChainId(value);
     if(!chain_id)throw new Error('HuFu 未返回有效的 Chain ID');
     return {chain_id};
    },readTimeout,'HuFu 网络查询超时，请重新选择 FullOn 主网钱包后连接。')));
   }catch{throw new Error('无法确认 HuFu 钱包网络或查询已超时。请重新选择 FullOn 主网钱包后连接。');}
  }},
  transact:args=>provider.transact(args)
 };
}
