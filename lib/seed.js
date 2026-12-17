'use strict';
// Entirely fictional demo data. Opening balances and subsequent transactions reconcile.
const examples = [
    ['C-1001', 'Cheque', 'CAD', 245000, [['DEBIT', 8500, 8], ['CREDIT', 125000, 5], ['DEBIT', 18750, 1]]],
    ['C-1002', 'Epargne', 'CAD', 720000, [['CREDIT', 50000, 19], ['CREDIT', 35000, 3]]],
    ['C-1003', 'CELI', 'CAD', 1480000, [['CREDIT', 125000, 23], ['CREDIT', 75000, 7]]],
    ['C-1004', 'Cheque', 'USD', 135000, [['DEBIT', 21000, 10], ['CREDIT', 40000, 2]]],
    ['C-1005', 'Epargne', 'EUR', 280000, [['CREDIT', 18000, 17], ['DEBIT', 5500, 4]]],
    ['C-1006', 'Cheque', 'CAD', 0, []]
];
const { decimal } = require('./domain');
function buildSeed(now = new Date()) {
    const date = (days) => new Date(now.getTime() - days * 86400000).toISOString();
    const accounts = [], operations = [];
    let id = 1;
    for (const [numero, typeCompte, devise, opening, entries] of examples) {
        let balance = opening;
        operations.push({ id: id++, numero, type: 'OUVERTURE', montant: decimal(opening), soldeApres: decimal(balance), devise, dateOperation: date(36) });
        for (const [type, amount, days] of entries) {
            balance += type === 'CREDIT' ? amount : -amount;
            operations.push({ id: id++, numero, type, montant: decimal(amount), soldeApres: decimal(balance), devise, dateOperation: date(days) });
        }
        accounts.push({ numero, typeCompte, devise, solde: decimal(balance), statut: 'ACTIF', dateCreation: date(36) });
    }
    return { accounts, operations };
}
module.exports = { buildSeed, examples };
