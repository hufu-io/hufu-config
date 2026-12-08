export const CONTRACT = 'hufu.config';
export const RPC = 'https://n4.flon.network';
export const CHAIN_ID = 'd4019d7d8633a337973408c6c00e5c4888933ad1b6ce10edddea8145317d8d12';
export const TABLES = [
 ['dapps','DApp 目录','setdapp','deldapp'], ['categories','分类','setcategory','delcategory'],
 ['homedapps','首页推荐','sethomedapp','delhomedapp'], ['banners','首页 Banner','setbanner','delbanner'],
 ['splashes','启动页','setsplash','delsplash'], ['networks','网络节点','setnetwork','delnetwork'],
 ['netgroups','网络分组','setnetgroup','delnetgroup'], ['assettokens','跨链资产','setasset','delasset'],
 ['tokens','FullOn 代币','settoken','deltoken'], ['features','功能开关','setfeature'],
 ['pqbfees','PQB 费用','setpqbfee'], ['tradebases','交易入口','settradebase'], ['global','全局配置','setadmin']
];
// Keep uint64 values exact, including unquoted integers returned by nodeos.
export function parseJSON(text) {
 const safe = text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, token => {
  if (token[0] === '"' || /[.eE]/.test(token)) return token;
  return Number.isSafeInteger(Number(token)) ? token : JSON.stringify(token);
 });
 return JSON.parse(safe);
}
export function message(error) { return typeof error === 'string' ? error : error?.error?.details?.[0]?.message || error?.message || JSON.stringify(error); }
export async function rpc(method, body = {}, fetcher = fetch) {
 const res = await fetcher(`${RPC}/v1/chain/${method}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:AbortSignal.timeout(20000)});
 const data = parseJSON(await res.text());
 if (!res.ok || data.error) throw new Error(message(data));
 return data;
}
export function assertChain(info) { if (info?.chain_id !== CHAIN_ID) throw new Error('请切换到 FullOn 主网钱包后再操作。'); }
export async function readTable(table, lower = '', call = rpc) {
 return call('get_table_rows', {json:true,code:CONTRACT,scope:CONTRACT,table,limit:50,lower_bound:lower});
}
export async function readAll(table, call = rpc) {
 const rows = []; let lower = ''; const seen = new Set();
 for (let page = 0; page < 2000; page++) {
  const result = await readTable(table, lower, call); rows.push(...result.rows);
  if (!result.more) return rows;
  lower = String(result.next_key ?? '');
  if (!lower || seen.has(lower)) throw new Error('节点分页异常，请重试。');
  seen.add(lower);
 }
 throw new Error('数据过多，请分批读取。');
}
export function fieldsFor(abi, action) {
 const item = abi.actions.find(a => a.name === action);
 if (!item) throw new Error(`当前合约不支持 ${action}`);
 const fields = []; let struct = abi.structs.find(s => s.name === item.type);
 while (struct) { fields.unshift(...struct.fields); struct = abi.structs.find(s => s.name === struct.base); }
 return fields;
}
export function fieldType(type, abi) {
 let optional=false;
 for(let depth=0;depth<20;depth++){
  if(/[?$]$/.test(type)){optional=true;type=type.slice(0,-1);continue;}
  const alias=abi.types?.find(t=>t.new_type_name===type);
  if(alias){type=alias.type;continue;}
  return {base:type,optional};
 }
 throw new Error('ABI 字段类型循环引用');
}
export function fieldValue(type, input, abi) {
 const {base,optional}=fieldType(type,abi);
 if(base==='bool')return optional?(input.value===''?undefined:input.value==='true'):input.checked;
 return input.value;
}
export function validate(type, value, abi, label = '') {
 if (type.endsWith('$') || type.endsWith('?')) {
  if (value === undefined || value === null || value === '') return undefined;
  return validate(type.slice(0,-1), value, abi, label);
 }
 if (type.endsWith('[]')) {
  const list = typeof value === 'string' ? parseJSON(value) : value;
  if (!Array.isArray(list)) throw new Error(`${label} 需要 JSON 数组`);
  return list.map(v => validate(type.slice(0,-2), v, abi, label));
 }
 const alias = abi.types?.find(t => t.new_type_name === type);
 if (alias) return validate(alias.type, value, abi, label);
 const struct = abi.structs.find(s => s.name === type);
 if (struct) {
  const obj = typeof value === 'string' ? parseJSON(value) : value;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error(`${label} 需要对象`);
  return Object.fromEntries(struct.fields.map(f=>[f.name,validate(f.type,obj[f.name],abi,`${label}.${f.name}`)]));
 }
 if (type === 'bool') { if (value !== true && value !== false) throw new Error(`${label} 需要布尔值`); return value; }
 if (/^uint(8|16|32|64|128)$/.test(type)) {
  const str = String(value ?? '');
  if (!/^\d+$/.test(str) || BigInt(str) >= 2n ** BigInt(type.slice(4))) throw new Error(`${label} 超出 ${type} 范围`);
  return Number(type.slice(4)) > 32 ? BigInt(str).toString() : Number(str);
 }
 const str = String(value ?? '');
 if (type === 'name' && (!/^[a-z1-5.]{1,13}$/.test(str) || (str.length === 13 && !/[.1-5a-j]$/.test(str)))) throw new Error(`${label} 不是有效的链上名称`);
 if (type === 'checksum256' && !/^[a-fA-F0-9]{64}$/.test(str)) throw new Error(`${label} 需要 64 位十六进制`);
 if (type === 'symbol' && !/^(?:[0-9]|1[0-8]),[A-Z]{1,7}$/.test(str)) throw new Error(`${label} 格式应为 4,FLON`);
 return str;
}
export function buildAction(abi, name, values, actor, permission='active') {
 if (!/^[a-z1-5.]{1,12}$/.test(actor)) throw new Error('钱包账户无效');
 validate('name', permission, abi, '签名权限');
 const data = Object.fromEntries(fieldsFor(abi,name).map(f=>[f.name,validate(f.type,values[f.name],abi,f.name)]).filter(([,value])=>value!==undefined));
 return {account:CONTRACT,name,authorization:[{actor,permission}],data};
}
export function editAction(table, row) {
 if (table === 'networks' && ['100','101'].includes(String(row?.id))) return 'setspark';
 return TABLES.find(t=>t[0]===table)[2];
}
export function editValues(table, row) {
 if (editAction(table,row) === 'setspark') return {is_main:row.is_main,enabled:row.enabled,ssp_url:row.rpc_url,bitcoin_data_url:row.bitcoin_data_url,explorer_url:row.explorer_url,operators:row.spark_operators,version:Number(row.config_version || 0)+1};
 return {...row, ...(table==='banners' && row.network_group_id == null ? {network_group_id:'0'} : {})};
}
export async function preflight(wallet, expectedAdmin, expectedVersion, call=rpc) {
 assertChain(await call('get_info'));
 assertChain(await wallet.rpc.get_info());
 const accounts = await wallet.requestAccountsHuFu();
 const actor = accounts?.[0]?.account;
 const state = (await readTable('global','',call)).rows[0];
 if (!state || (actor !== state.admin && actor !== CONTRACT)) throw new Error('当前钱包不是链上配置管理员。');
 if (state.admin !== expectedAdmin || String(state.config_version ?? 0) !== String(expectedVersion ?? 0)) throw new Error('链上配置已变化，请刷新后重新检查修改。');
 return actor;
}
