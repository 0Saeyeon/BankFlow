'use strict';
// DOM smoke test: exercises the script with stub elements and the real local
// demo HTTP API. CSS layout, actual browser interactions and accessibility
// still require a real browser.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createApp } = require('../server');
const { createMemoryStore } = require('../lib/memory-store');

test('frontend smoke: dashboard, currency switch, account and history filters',async t=>{
    const server=createApp(createMemoryStore(),'demo').listen(0,'127.0.0.1');
    await new Promise(r=>server.once('listening',r));
    t.after(()=>new Promise(r=>server.close(r)));
    const base='http://127.0.0.1:'+server.address().port;
    const html=await (await fetch(base)).text();
    assert.match(html,/BankFlow/);
    assert.equal((await fetch(base+'/style.css')).status,200);
    assert.equal((await fetch(base+'/script.js')).status,200);
    const ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
    assert.equal(ids.length,new Set(ids).size);
    const elements=Object.fromEntries(ids.map(id=>[id,{
        id,value:id==='dashboard-currency'?'CAD':'',hidden:false,textContent:'',innerHTML:'',
        addEventListener(event,fn){this[event]=fn;},classList:{toggle(){}},dataset:{}
    }]));
    const document={getElementById(id){assert.ok(elements[id],id);return elements[id];},querySelectorAll(){return [];},addEventListener(){}};
    const context=vm.createContext({document,location:{hash:'#dashboard'},history:{replaceState(){}},
        window:{scrollTo(){},addEventListener(){}},Intl,Date,console,fetch:(p,o)=>fetch(base+p,o),setTimeout,clearTimeout});
    vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../public/script.js'),'utf8'),context);
    for(let i=0;i<100;i++){
        if(elements['total-balance'].textContent && elements['total-balance'].textContent!=='—') break;
        await new Promise(r=>setTimeout(r,20));
    }
    assert.equal(elements['active-count'].textContent,4);
    assert.match(elements['dashboard-accounts'].innerHTML,/C-1001/);
    assert.doesNotMatch(elements['dashboard-accounts'].innerHTML,/C-1004/);
    assert.match(elements['flow-chart'].innerHTML,/bar-pair/);
    elements['dashboard-currency'].value='USD';elements['dashboard-currency'].change();
    assert.equal(elements['active-count'].textContent,1);
    assert.match(elements['dashboard-accounts'].innerHTML,/C-1004/);
    vm.runInContext("switchView('accounts',false)",context);
    elements['account-search'].value='C-1002';elements['account-search'].input();
    assert.match(elements['all-accounts'].innerHTML,/C-1002/);
    assert.doesNotMatch(elements['all-accounts'].innerHTML,/C-1001/);
    vm.runInContext("switchView('history',false)",context);
    elements['history-search'].value='C-1001';elements['history-search'].input();
    assert.match(elements['all-history'].innerHTML,/C-1001/);
    assert.doesNotMatch(elements['all-history'].innerHTML,/C-1002/);
});
