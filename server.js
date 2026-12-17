'use strict';
require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('node:path');
const { accountNumber, cents, newAccount, AppError } = require('./lib/domain');

// Retains the routes from the original school REST API, plus transaction history.
function createApp(store, mode = 'mysql') {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({limit: '16kb'}));
    app.use(express.static(path.join(__dirname,'public')));
    app.get('/api/status', (_req,res)=>res.json({ mode }));
    app.get('/getAllAccounts', async (_req,res)=>res.json(await store.list()));
    app.get('/getAccount/:numero', async (req,res)=>{
        const account = await store.get(accountNumber(req.params.numero));
        if (!account) throw new AppError(404,'Compte non trouvé.');
        res.json(account);
    });
    app.post('/createAccount', async (req,res)=>{
        const account = await store.create(newAccount(req.body));
        res.status(201).json({ message:'Compte créé.', account });
    });
    const operate = type => async (req,res)=>{
        const account = await store.operate(accountNumber(req.params.numero),type,cents(req.params.montant,true));
        res.json({ message: type==='CREDIT'?'Compte crédité.':'Compte débité.', account });
    };
    app.put('/creditAccount/:numero/:montant',operate('CREDIT'));
    app.put('/debitAccount/:numero/:montant',operate('DEBIT'));
    // Compatibility with the routes used in the original Banque project.
    app.put('/crediterAccount/:numero/:montant',operate('CREDIT'));
    app.put('/debiterAccount/:numero/:montant',operate('DEBIT'));
    app.delete('/closeAccount/:numero', async (req,res)=>{
        const account = await store.operate(accountNumber(req.params.numero),'FERMETURE');
        res.json({message:'Compte fermé. Son historique reste disponible.', account});
    });
    app.get('/getTransactions', async (req,res)=>{
        const numero = req.query.numero === undefined ? undefined : accountNumber(req.query.numero);
        res.json(await store.history(numero));
    });
    app.use((_req,res)=>res.status(404).json({message:'Route inconnue.'}));
    app.use((err,_req,res,_next)=>{
        if (err instanceof AppError) return res.status(err.status).json({message:err.message});
        if (err.type === 'entity.parse.failed') return res.status(400).json({message:'JSON invalide.'});
        if (err.status === 413) return res.status(413).json({message:'Requête trop volumineuse.'});
        console.error('Erreur serveur :',err.code || err.name);
        res.status(500).json({message:'Erreur serveur. Vérifiez la connexion à la base.'});
    });
    return app;
}
async function main() {
    const demo = process.argv.includes('--demo');
    let store, pool;
    if (demo) {
        store = require('./lib/memory-store').createMemoryStore();
    } else {
        pool = require('./db').createPool();
        try {
            // Fail early when schema or credentials are missing.
            await pool.query('SELECT numero, statut FROM Compte LIMIT 0');
            await pool.query('SELECT id, soldeApres FROM Operation LIMIT 0');
            store = require('./lib/mysql-store').createMysqlStore(pool);
        } catch (err) {
            await pool.end();
            throw err;
        }
    }
    const port = Number(process.env.PORT || 3000);
    const server = createApp(store, demo?'demo':'mysql').listen(port,'127.0.0.1',()=>{
        console.log('BankFlow : http://127.0.0.1:'+server.address().port+' ('+(demo?'démo en mémoire':'MySQL / MariaDB')+')');
    });
    server.on('error', async err => {
        console.error('Le serveur ne peut pas démarrer :', err.code || err.message);
        if (pool) await pool.end();
        process.exitCode=1;
    });
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
        server.close(async()=>{ if(pool) await pool.end(); process.exit(0); });
    });
}
if(require.main===module) main().catch(err=>{
    console.error('Impossible de démarrer BankFlow :',err.code || err.message);
    console.error('Vérifiez le serveur SQL, .env et db/schema.sql, ou utilisez npm run demo.');
    process.exitCode=1;
});
module.exports = { createApp };
