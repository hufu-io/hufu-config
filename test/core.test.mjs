import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseJSON,validate,fieldType,fieldValue,fieldsFor,buildAction,editValues,editAction,readAll,preflight,CHAIN_ID,TABLES} from '../public/core.mjs';
const abi=JSON.parse(await readFile(new URL('./abi.fixture.json',import.meta.url)));
test('unquoted uint64 values and strings round trip without losing precision',()=>{
 const obj=parseJSON('{"id":18446744073709551615,"sort":1,"label":"12345678901234567890 and \\\"test\\\"","array":[9007199254740993]}');
 assert.equal(obj.id,'18446744073709551615');assert.equal(obj.sort,1);assert.equal(obj.array[0],'9007199254740993');assert.equal(obj.label,'12345678901234567890 and "test"');
});
test('ABI based values enforce integer bounds and preserve uint64 arrays',()=>{
 assert.equal(validate('uint64','18446744073709551615',abi),'18446744073709551615');
 for(const n of ['18446744073709551616','-1','1.1','',undefined])assert.throws(()=>validate('uint64',n,abi));
 assert.throws(()=>validate('uint8','256',abi));assert.throws(()=>validate('bool','false',abi));
 assert.deepEqual(validate('uint64[]','[9007199254740993,"18446744073709551615"]',abi),['9007199254740993','18446744073709551615']);
 assert.throws(()=>validate('name','evil<script>',abi));assert.throws(()=>validate('checksum256','x',abi));
 assert.equal(validate('symbol','4,FLON',abi),'4,FLON');
});
test('every supported table maps to deployed actions and deletion interfaces',()=>{
 for(const [, ,set,del] of TABLES){assert.doesNotThrow(()=>fieldsFor(abi,set));if(del)assert.deepEqual(fieldsFor(abi,del),[{name:'id',type:'uint64'}]);}
 for(const action of ['setspark','setassets','setdappgroup','bumpconfig'])assert.doesNotThrow(()=>fieldsFor(abi,action));
});
test('action locks target, authorization and strips table-only fields',()=>{
 const a=buildAction(abi,'setpqbfee',{network:'mainnet',fixed_sats:'900',enabled:false,revision:3},'flonian');
 assert.deepEqual(a,{account:'hufu.config',name:'setpqbfee',authorization:[{actor:'flonian',permission:'active'}],data:{network:'mainnet',fixed_sats:'900',enabled:false}});
 assert.throws(()=>buildAction(abi,'other',{},'flonian'));
});
test('legacy banner extension defaults and Spark reserved rows use dedicated action',()=>{
 assert.equal(editValues('banners',{id:1}).network_group_id,'0');
 const row={id:100,is_main:true,enabled:true,rpc_url:'https://ssp.example',bitcoin_data_url:'https://btc.example',explorer_url:'https://scan.example',spark_operators:['a','b','c'],config_version:4};
 assert.equal(editAction('networks',row),'setspark');assert.equal(editValues('networks',row).version,5);assert.equal(editValues('networks',row).ssp_url,row.rpc_url);
});
test('export follows next_key rather than assuming a single page',async()=>{
 const calls=[];const call=async(method,args)=>{calls.push(args.lower_bound);return args.lower_bound?{rows:[{id:'9007199254740993'}],more:false}:{rows:[{id:1}],more:true,next_key:'9007199254740993'};};
 assert.equal((await readAll('tokens',call)).length,2);assert.deepEqual(calls,['','9007199254740993']);
 await assert.rejects(readAll('tokens',async()=>({rows:[],more:true,next_key:'1'})),/分页异常/);
});
const state={admin:'flonian',config_version:146};
const call=async(method)=>method==='get_info'?{chain_id:CHAIN_ID}:{rows:[state]};
const wallet=(actor='flonian',chain=CHAIN_ID)=>({rpc:{get_info:async()=>({chain_id:chain})},requestAccountsHuFu:async()=>[{account:actor}]});
test('preflight accepts admin and contract, rejects other accounts and wrong chains',async()=>{
 assert.equal(await preflight(wallet(),'flonian',146,call),'flonian');
 assert.equal(await preflight(wallet('hufu.config'),'flonian',146,call),'hufu.config');
 await assert.rejects(preflight(wallet('someone'),'flonian',146,call),/管理员/);
 await assert.rejects(preflight(wallet('flonian','testnet'),'flonian',146,call),/主网/);
 await assert.rejects(preflight(wallet(),'flonian',145,call),/已变化/);
 await assert.rejects(preflight(wallet(),'oldadmin',146,call),/已变化/);
});

test('optional booleans preserve omit, enabled and disabled in action payload',()=>{
 assert.deepEqual(fieldType('bool$',abi),{base:'bool',optional:true});
 assert.equal(fieldValue('bool$',{value:''},abi),undefined);
 assert.equal(fieldValue('bool$',{value:'true'},abi),true);
 assert.equal(fieldValue('bool$',{value:'false'},abi),false);
 const base={exchange:'truedex',base_url:'https://spot.truedex.io/spot/'};
 const omitted=buildAction(abi,'settradebase',base,'flonian');
 assert.equal(Object.hasOwn(omitted.data,'enable'),false);
 for(const enable of [true,false])assert.equal(buildAction(abi,'settradebase',{...base,enable},'flonian').data.enable,enable);
 assert.throws(()=>buildAction(abi,'settradebase',{...base,enable:'0'},'flonian'),/布尔值/);
 assert.deepEqual(fieldType('string[]$',abi),{base:'string[]',optional:true});
 assert.equal(fieldValue('bool',{checked:false},abi),false);
});
