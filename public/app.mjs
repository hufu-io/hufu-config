import {prepareProvider, walletAdapter} from './hufu.mjs';
import {CONTRACT, TABLES, rpc, readTable, readAll, assertChain, fieldsFor, buildAction, editAction, editValues, preflight, message, validate, fieldType, fieldValue} from './core.mjs';
const $ = id => document.getElementById(id);
const labels = {id:'记录 ID',admin:'管理员账户',chain_name:'链名称',chain_id:'链 ID',token_name:'代币名称',token_type:'代币类型',symbol:'代币符号',sym:'精度与符号',token_contract:'代币合约',contract_address:'合约地址',decimals:'小数位',icon_uri:'图标地址',is_main_network:'主网资产',source_id:'来源 ID',token_id:'Token ID',tid:'平台代币 ID',platform:'平台',content_zh:'中文说明',content_en:'英文说明',recommended:'推荐',enable:'启用',enabled:'启用',sort:'排序',network_group_id:'网络分组 ID',category_id:'分类 ID',name_zh:'中文名称',name_en:'英文名称',description_zh:'中文描述',description_en:'英文描述',link:'DApp 链接',dapp_id:'DApp ID',locale:'语言',title:'标题',image_uri:'图片地址',direct_url:'跳转地址',subtitle:'副标题',action_label:'按钮文案',disclaimer:'提示文案',template_id:'模板',duration_sec:'展示秒数',label:'名称',rpc_url:'RPC 地址',explorer_url:'浏览器地址',is_main:'主网',network_ids:'网络 ID 列表',visible:'显示分类',key:'功能标识',network:'网络',fixed_sats:'固定费用（sats）',exchange:'交易所',base_url:'交易入口地址',ssp_url:'Spark 服务地址',bitcoin_data_url:'Bitcoin 数据地址',operators:'Spark Operators',version:'Spark 配置版本',assets:'批量资产（JSON 数组）'};
const actionNames = {setspark:'Spark 网络',setassets:'批量资产',setdappgroup:'调整 DApp 分组',bumpconfig:'递增配置版本',setadmin:'更换管理员'};
let abi, globalState, actor='', table='dapps', rows=[], next='', loading=false, epoch=0, draft, pending, sending=false, loaded=false, connecting=false;
const el = (tag,text,cls) => { const e=document.createElement(tag); if(text!==undefined)e.textContent=text; if(cls)e.className=cls;return e; };
function notice(text,error=false){$('notice').textContent=text;$('notice').dataset.error=error;}
function allowed(){return loaded && !!actor && (actor===globalState?.admin||actor===CONTRACT);}
function updateWallet(){
 $('account').textContent=actor||'未连接';$('connect-label').textContent=connecting?'连接中…':actor||'连接 HuFu';
 $('connect').disabled=connecting;$('connect').setAttribute('aria-busy',String(connecting));
 $('connect').classList.toggle('is-connected',Boolean(actor));$('connect').title=actor?'查看账户与合约信息':'连接 HuFu 钱包';
 $('account-chevron').toggleAttribute('hidden',!actor);
 $('account-role').textContent=allowed()?'管理员':'只读';
 $('account-help').textContent=allowed()?'可管理所有配置，修改后由 HuFu 确认签名。':loaded?`管理配置需使用 ${globalState.admin} 或 hufu.config 授权。`:'正在读取链上权限。';
 $('account-explorer').href=actor?`https://flonscan.io/account/${encodeURIComponent(actor)}`:'https://flonscan.io/account/hufu.config';
 $('add').disabled=!allowed()||loading;$('add').textContent=table==='global'?'更换管理员':'新增';
 if(!actor)closeAccountMenu();
}
function closeAccountMenu(restore=false){$('account-menu').hidden=true;$('connect').setAttribute('aria-expanded','false');if(restore)$('connect').focus();}
function toggleAccountMenu(){const open=$('account-menu').hidden;$('account-menu').hidden=!open;$('connect').setAttribute('aria-expanded',String(open));if(open)$('account-menu').querySelector('a,button').focus();}
async function walletReady(prepare=false){return walletAdapter(await prepareProvider(window,{prepare}));}
async function connect(){
 if(connecting)return;connecting=true;actor='';updateWallet();renderRows();renderExtra();notice('正在准备 HuFu 钱包，请在钱包中选择 FullOn 主网账户…');
 try{
  const w=await walletReady(true);
  notice('正在等待 HuFu 返回账户，请完成钱包选择…');
  const selected=(await w.requestAccountsHuFu())[0].account;
  notice('账户已选择，正在确认 FullOn 主网…');
  assertChain(await w.rpc.get_info());actor=selected;
  notice(allowed()?'管理员已连接，可以编辑配置。':'钱包已连接，当前账户仅可查看；请切换至链上管理员。');
 }catch(e){actor='';notice(message(e),true);}
 finally{connecting=false;updateWallet();renderRows();renderExtra();}
}
function tabInfo(){return TABLES.find(t=>t[0]===table);}
const navGroups=[['内容管理',['dapps','categories','homedapps','banners','splashes']],['网络与资产',['networks','netgroups','assettokens','tokens']],['系统设置',['features','pqbfees','tradebases','global']]];
function renderTabs(){
 $('directory-current').textContent=tabInfo()[1];
 $('tabs').replaceChildren(...navGroups.map(([name,keys])=>{
  const group=el('section',undefined,'nav-group'),heading=el('h3',name),items=el('div',undefined,'nav-items');
  items.append(...keys.map(key=>{const t=TABLES.find(t=>t[0]===key),b=el('button',t[1]);b.dataset.table=key;b.setAttribute('aria-current',String(key===table));b.onclick=()=>{if(key===table)return;table=key;$('search').value='';renderTabs();load();};return b;}));
  group.append(heading,items);return group;
 }));
}
async function load(append=false){
 const token=++epoch, selected=table;loading=true;updateWallet();$('refresh').disabled=true;$('more').disabled=true;$('export').disabled=true;
 if(!append){rows=[];next='';$('rows').replaceChildren(el('div','正在读取链上数据…','empty'));}
 $('title').textContent=tabInfo()[1];$('count').textContent='读取中…';
 try{
  const [state,result]=await Promise.all([readTable('global'),readTable(selected,append?next:'')]);
  if(token!==epoch)return;
  globalState=state.rows[0];if(!globalState)throw new Error('合约尚未初始化');
  $('admin').textContent=globalState.admin;$('version').textContent=globalState.config_version??'0';
  rows=append?[...rows,...result.rows]:result.rows;next=result.more?String(result.next_key||''):'';
  if(result.more&&!next)throw new Error('节点分页游标缺失');
  loaded=true;renderRows();if(!connecting)notice(`已同步主网配置 · ${new Date().toLocaleTimeString('zh-CN',{hour12:false})}`);
 }catch(e){if(token!==epoch)return;loaded=false;$('rows').replaceChildren(el('div','读取失败，请点击刷新重试。','empty'));notice(message(e),true);}
 finally{if(token===epoch){loading=false;updateWallet();$('refresh').disabled=false;$('more').disabled=false;$('export').disabled=!loaded;renderExtra();}}
}
function titleOf(row){return row.name_zh||row.name_en||row.title||row.label||row.token_name||row.key||row.exchange||row.network||row.admin||row.sym||row.symbol||`推荐 DApp #${row.dapp_id??row.id??''}`;}
function renderRows(){
 const q=$('search').value.toLowerCase();const filtered=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q));
 $('count').textContent=`已读取 ${rows.length} 条${next?' · 还有更多':''}${q?` · 匹配 ${filtered.length} 条`:''}`;
 $('more').hidden=!next;
 const nodes=filtered.map(row=>{
  const item=el('article',undefined,'row'),main=el('div',undefined,'row-main'),title=el('div',undefined,'row-title');title.append(el('span',titleOf(row)),el('span',row.id!=null?`#${row.id}`:table,'row-id'));
  const enabled=row.enabled??row.enable??row.visible;if(enabled!==undefined)title.append(el('span',enabled?'已启用':'已停用',`badge${enabled?'':' off'}`));
  main.append(title);
  const details=Object.entries(row).filter(([k])=>!['name_zh','name_en','title','label','enabled','enable','visible','id','icon_uri','image_uri'].includes(k)).map(([k,v])=>`${labels[k]||k}: ${typeof v==='object'?JSON.stringify(v):v}`).join(' · ');
  main.append(el('small',details.slice(0,320)));item.append(main);
  const tools=el('div',undefined,'row-actions'),view=el('button','查看');view.onclick=()=>openEditor(editAction(table,row),editValues(table,row),row,true);tools.append(view);
  if(allowed()){
   const edit=el('button','编辑');edit.onclick=()=>openEditor(editAction(table,row),editValues(table,row),row);tools.append(edit);
   const delName=tabInfo()[3];if(delName && !(table==='networks'&&['100','101'].includes(String(row.id)))){const del=el('button','删除','danger');del.onclick=()=>reviewAction(buildAction(abi,delName,{id:row.id},actor),row);tools.append(del);}
  }
  item.append(tools);return item;
 });
 $('rows').replaceChildren(...(nodes.length?nodes:[el('div',q?'没有匹配的记录。':'暂无配置，可由管理员新增。','empty')]));
}
function renderExtra(){
 const actions=table==='networks'?['setspark']:table==='assettokens'?['setassets']:table==='dapps'?['setdappgroup']:table==='global'?['bumpconfig']:[];
 $('extra').replaceChildren(...actions.map(name=>{const b=el('button',actionNames[name]);b.disabled=!allowed();b.onclick=()=>openEditor(name,{});return b;}));
}
function defaults(field){const {base,optional}=fieldType(field.type,abi);if(optional)return '';if(field.name==='id')return '';if(base==='bool')return !['is_main','is_main_network'].includes(field.name);if(base.endsWith('[]'))return '[]';if(/^uint/.test(base))return '0';return {locale:'all',template_id:'pqb-v1',duration_sec:'3',exchange:'truedex',network_group_id:'0'}[field.name]??'';}
function openEditor(name,values={},before=null,readonly=false){
 if(!abi)return;if(readonly&&name==='setspark')values={...values,version:before.config_version??0};draft={name,before,readonly,version:globalState.config_version,admin:globalState.admin};
 $('action-name').textContent=`${CONTRACT} / ${name}`;$('edit-title').textContent=readonly?'查看配置':`${before?'编辑':'新增'}${actionNames[name]||tabInfo()[1]}`;
 $('form-note').textContent=name==='setspark'?'Spark 使用专用接口；配置版本必须大于链上版本，100 / 101 保留为主网 / Regtest。':name==='setadmin'?'更换管理员会改变后续配置的管理权限，请确认新账户正确。':name==='setassets'?'一次最多 100 个资产对象。uint64 字段建议用字符串表示，避免精度损失。':'ID 相同时会更新已有记录。排序值越小越靠前。';
 const controls=fieldsFor(abi,name).map(field=>{
  const label=el('label',labels[field.name]||field.name,'field');label.append(el('small',`${field.name} · ${field.type}`));
  const value=values[field.name]??defaults(field);const {base,optional}=fieldType(field.type,abi);let input;
  if(base==='bool'&&optional){
   input=el('select');for(const [key,text] of [['','保留原设置（不传此字段）'],['true','启用'],['false','停用']]){const option=el('option',text);option.value=key;input.append(option);}
   input.value=value===''?'':[true,1,'1'].includes(value)?'true':'false';
  }
  else if(base==='bool'){input=el('input');input.type='checkbox';input.checked=value===true||value===1||value==='1';}
  else if(base.endsWith('[]')||/description|content|disclaimer|subtitle/.test(field.name)){input=el('textarea');input.value=typeof value==='object'?JSON.stringify(value,null,2):value;}
  else {input=el('input');input.type='text';input.value=value;if(/^uint/.test(base))input.inputMode='numeric';input.autocomplete='off';}
  input.name=field.name;input.disabled=readonly;label.append(input);return label;
 });
 $('fields').replaceChildren(...controls);
 if(before){const details=el('details'),summary=el('summary','完整链上记录'),raw=el('pre',JSON.stringify(before,null,2));details.append(summary,raw);$('fields').append(details);}$('edit-form').elements.permission.closest('label').hidden=readonly;$('edit-form').querySelector('[type=submit]').hidden=readonly;$('form-error').textContent='';$('editor').showModal();
}
$('edit-form').onsubmit=async e=>{e.preventDefault();try{
 const values=Object.fromEntries(fieldsFor(abi,draft.name).map(f=>{const input=$('edit-form').elements[f.name];return [f.name,fieldValue(f.type,input,abi)];}));
 const action=buildAction(abi,draft.name,values,actor,$('edit-form').elements.permission.value);
 let before=draft.before;
 if(!before && !['setassets','setspark','setdappgroup','bumpconfig'].includes(action.name)){
  const key=['id','key','network','exchange'].find(k=>action.data[k]!==undefined);
  if(key){const page=await readTable(table,String(action.data[key]));before=page.rows.find(r=>String(r[key])===String(action.data[key]))??null;}
 }
 reviewAction(action,before,draft);
 }catch(err){$('form-error').textContent=message(err);}};
function reviewAction(action,before,source={admin:globalState.admin,version:globalState.config_version}){
 pending={action,before,admin:source.admin,version:source.version};$('send').disabled=false;
 $('changes').replaceChildren();
 const deletion=action.name.startsWith('del');const original=before?editValues(table,before):{};
 for(const field of fieldsFor(abi,action.name)){
  if(original[field.name]===undefined)continue;
  try{original[field.name]=validate(field.type,fieldType(field.type,abi).base==='bool'?[true,1,'1'].includes(original[field.name]):original[field.name],abi,field.name);}catch{}
 }
 if(deletion){const box=el('div',undefined,'change');box.append(el('b','删除整条记录（不可撤销）'),el('del',JSON.stringify(before,null,2)));$('changes').append(box);}
 else for(const [key,value] of Object.entries(action.data)){
  if(before&&JSON.stringify(original[key])===JSON.stringify(value))continue;
  const box=el('div',undefined,'change');box.append(el('b',labels[key]||key));if(before)box.append(el('del',`原值：${JSON.stringify(original[key]??null)}`));box.append(el('ins',`新值：${JSON.stringify(value)}`));$('changes').append(box);
 }
 if(!$('changes').children.length)$('changes').append(el('p',action.name==='bumpconfig'?'将配置版本递增 1，通知客户端重新同步。':'数据没有变化；提交仍可能触发配置版本更新。'));
 $('transaction').textContent=JSON.stringify({actions:[action]},null,2);$('review-error').textContent='';$('review').showModal();
}
$('send').onclick=async()=>{
 if(sending)return;sending=true;$('send').disabled=true;$('review-error').textContent='';$('review-note').textContent='正在核对钱包、网络与链上配置…';
 let submitted=false;
 try{
  const w=await walletReady();const current=await preflight(w,pending.admin,pending.version);
  if(current!==pending.action.authorization[0].actor)throw new Error('钱包账户已切换，请重新连接并预览。');
  const currentAbi=(await rpc('get_abi',{account_name:CONTRACT})).abi;
  if(JSON.stringify(currentAbi)!==JSON.stringify(abi))throw new Error('合约接口已更新，请重新打开页面后检查。');
  $('review-note').textContent='请在 HuFu 中确认交易；等待期间请勿重复提交。';
  const result=await w.transact({transaction:{actions:[pending.action]}});
  if(result?.error || result?.code || result?.processed?.except)throw new Error(message(result.error||result.processed?.except||result));
  const tx=result?.transaction_id||result?.processed?.id;
  if(!tx)throw new Error('钱包未返回交易 ID，请到区块浏览器核对结果后再操作。');
  submitted=true;$('review').close();$('editor').close();
  await load();notice(`交易已广播：${tx}。等待链上确认后生效。`);
  const link=el('a','查看交易');link.href=`https://flonscan.io/transaction/${encodeURIComponent(tx)}`;link.target='_blank';link.rel='noopener';$('notice').append(document.createTextNode(' '),link);
 }catch(e){$('review-error').textContent=message(e);}
 finally{sending=false;$('send').disabled=submitted;$('review-note').textContent='确认后将打开 HuFu 钱包，请在钱包中检查并授权。';}
};
function closeReview(){if(!sending)$('review').close();}
$('review').addEventListener('cancel',e=>{if(sending)e.preventDefault();});
$('close-review').onclick=closeReview;$('back-review').onclick=closeReview;
$('close-edit').onclick=()=>$('editor').close();$('cancel-edit').onclick=()=>$('editor').close();
$('connect').onclick=()=>{if(actor)toggleAccountMenu();else connect();};
$('switch-wallet').onclick=()=>{closeAccountMenu();connect();};
$('disconnect-wallet').onclick=()=>{actor='';closeAccountMenu(true);updateWallet();renderRows();renderExtra();notice('已断开当前页面连接。链上数据仍可查看。');};
document.addEventListener('pointerdown',e=>{if(!$('wallet-root').contains(e.target))closeAccountMenu();});
$('wallet-root').addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();closeAccountMenu(true);}
 if(e.key==='Tab'){if(!$('account-menu').hidden)setTimeout(()=>{if(!$('wallet-root').contains(document.activeElement))closeAccountMenu();},0);}
 if(['ArrowDown','ArrowUp'].includes(e.key)&&actor){e.preventDefault();if($('account-menu').hidden){toggleAccountMenu();return;}const items=[...$('account-menu').querySelectorAll('a,button')];const i=items.indexOf(document.activeElement);items[(i+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus();}
});
const desktop=matchMedia('(min-width: 761px)');
$('config-directory').querySelector('summary').addEventListener('click',e=>{if(desktop.matches)e.preventDefault();});
desktop.addEventListener('change',e=>{if(e.matches)$('config-directory').open=true;});$('refresh').onclick=()=>load();$('more').onclick=()=>load(true);$('search').oninput=renderRows;
$('add').onclick=()=>{if(table==='global')openEditor('setadmin',{admin:globalState.admin},globalState);else openEditor(tabInfo()[2],{});};
$('export').onclick=async()=>{const selected=table;$('export').disabled=true;try{const data=await readAll(selected);const url=URL.createObjectURL(new Blob([JSON.stringify({contract:CONTRACT,table:selected,exported_at:new Date().toISOString(),rows:data},null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=`hufu-config-${selected}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);notice(`已导出 ${data.length} 条 ${selected} 记录。`);}catch(e){notice(message(e),true);}finally{$('export').disabled=!loaded;}};
async function init(){renderTabs();try{assertChain(await rpc('get_info'));abi=(await rpc('get_abi',{account_name:CONTRACT})).abi;if(!abi)throw new Error('合约 ABI 不可用');await load();}catch(e){notice(message(e),true);$('rows').replaceChildren(el('div','连接失败，请重新加载页面。','empty'));}}
init();
