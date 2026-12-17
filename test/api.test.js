'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { createMemoryStore } = require('../lib/memory-store');
const { cents, decimal } = require('../lib/domain');
const { buildSeed } = require('../lib/seed');

test('decimal conversion is exact and rejects invalid values',()=>{
    assert.equal(cents('0.01'),1);assert.equal(cents('99999999.99'),9999999999);
    assert.equal(decimal(cents('10.10')-cents('0.01')),'10.09');
    for(const bad of ['-1','1.001','Infinity','1e2','',null,{},'100000000']) assert.throws(()=>cents(bad));
    assert.throws(()=>cents('0',true));
});
test('seed operation balances reconcile to all six accounts',()=>{
    const seed=buildSeed();
    assert.equal(seed.accounts.length,6);
    for(const account of seed.accounts) {
        const entries=seed.operations.filter(e=>e.numero===account.numero);
        let total=0;
        for(const entry of entries) {
            total+=entry.type==='DEBIT'?-cents(entry.montant):cents(entry.montant);
            assert.equal(decimal(total),entry.soldeApres);
        }
        assert.equal(decimal(total),account.solde);
    }
});
test('REST API: create, duplicate, validations, movements, closure and retained history',async t=>{
    const server=createApp(createMemoryStore(false),'demo').listen(0,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const base='http://127.0.0.1:'+server.address().port;
    async function call(path,method='GET',body) {
        const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
        return {status:res.status,data:await res.json()};
    }
    const valid={numero:'C-9001',typeCompte:'Cheque',devise:'CAD',solde:'12.34'};
    assert.equal((await call('/api/status')).data.mode,'demo');
    assert.equal((await call('/getAllAccounts')).data.length,0);
    assert.equal((await call('/getAccount/C-9999')).status,404);
    assert.equal((await call('/createAccount','POST',{...valid,numero:'invalid'})).status,400);
    assert.equal((await call('/createAccount','POST',{...valid,devise:'XYZ'})).status,400);
    assert.equal((await call('/createAccount','POST',{...valid,solde:'1.234'})).status,400);
    assert.equal((await call('/createAccount','POST',valid)).status,201);
    assert.equal((await call('/createAccount','POST',valid)).status,409);
    assert.equal((await call('/getAccount/C-9001')).data.solde,'12.34');
    assert.equal((await call('/creditAccount/C-9001/0','PUT')).status,400);
    assert.equal((await call('/creditAccount/C-9001/3.21','PUT')).data.account.solde,'15.55');
    assert.equal((await call('/debitAccount/C-9001/20','PUT')).status,400);
    assert.equal((await call('/debitAccount/C-9999/1','PUT')).status,404);
    assert.equal((await call('/closeAccount/C-9001','DELETE')).status,409);
    assert.equal((await call('/debiterAccount/C-9001/15.55','PUT')).data.account.solde,'0.00');
    assert.equal((await call('/closeAccount/C-9001','DELETE')).data.account.statut,'FERME');
    assert.equal((await call('/creditAccount/C-9001/1','PUT')).status,409);
    const entries=(await call('/getTransactions?numero=C-9001')).data;
    assert.equal(entries.length,4);
    assert.deepEqual(entries.map(r=>r.type),['FERMETURE','DEBIT','CREDIT','OUVERTURE']);
    assert.equal((await call('/some-unknown-route')).status,404);
});
test('maximum balance and concurrent debit checks',async ()=>{
    const repo=createMemoryStore(false);
    await repo.create({numero:'C-9991',typeCompte:'Cheque',devise:'CAD',solde:'99999999.99'});
    await assert.rejects(repo.operate('C-9991','CREDIT',1),{status:400});
    await repo.create({numero:'C-9992',typeCompte:'Cheque',devise:'CAD',solde:'10.00'});
    const r=await Promise.allSettled([repo.operate('C-9992','DEBIT',700),repo.operate('C-9992','DEBIT',700)]);
    assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
    assert.equal((await repo.get('C-9992')).solde,'3.00');
});
