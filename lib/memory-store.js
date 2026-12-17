'use strict';
const { AppError, decimal, applyOperation } = require('./domain');
const { buildSeed } = require('./seed');
function createMemoryStore(seed = true) {
    const initial = seed ? buildSeed() : { accounts: [], operations: [] };
    const accounts = new Map(initial.accounts.map(a => [a.numero, a]));
    const operations = initial.operations;
    let id = operations.length + 1;
    function record(account, type, amount) {
        operations.push({ id: id++, numero: account.numero, type, montant: decimal(amount),
            soldeApres: account.solde, devise: account.devise, dateOperation: new Date().toISOString() });
    }
    return {
        async list() { return Array.from(accounts.values()).sort((a,b)=>a.numero.localeCompare(b.numero)); },
        async get(numero) { return accounts.get(numero) || null; },
        async history(numero) { return operations.filter(r=>!numero || r.numero===numero)
            .slice().sort((a,b)=>new Date(b.dateOperation)-new Date(a.dateOperation)||b.id-a.id); },
        async create(data) {
            if (accounts.has(data.numero)) throw new AppError(409,'Compte déjà existant.');
            const account = { ...data, statut: 'ACTIF', dateCreation: new Date().toISOString() };
            accounts.set(data.numero, account);
            record(account, 'OUVERTURE', Math.round(Number(account.solde)*100));
            return account;
        },
        async operate(numero, operation, amount = 0) {
            const account = accounts.get(numero);
            const changes = applyOperation(account, operation, amount);
            const updated = { ...account, ...changes };
            accounts.set(numero, updated);
            record(updated, operation, amount);
            return updated;
        }
    };
}
module.exports = { createMemoryStore };
