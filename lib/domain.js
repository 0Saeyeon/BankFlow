'use strict';
const TYPES = ['Cheque', 'Epargne', 'CELI'];
const CURRENCIES = ['CAD', 'USD', 'EUR'];
const MAX = 9999999999; // DECIMAL(10,2), in cents

class AppError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
function accountNumber(value) {
    if (typeof value !== 'string' || !/^C-\d{4}$/.test(value))
        throw new AppError(400, 'Le numéro doit respecter le format C-1234.');
    return value;
}
function cents(value, positive = false) {
    const text = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(text))
        throw new AppError(400, 'Montant invalide : maximum 8 chiffres et 2 décimales.');
    const parts = text.split('.');
    const amount = Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2, '0'));
    if (!Number.isSafeInteger(amount) || amount > MAX || (positive && amount <= 0))
        throw new AppError(400, 'Montant invalide.');
    return amount;
}
function decimal(amount) {
    return (amount / 100).toFixed(2);
}
function newAccount(body) {
    const { numero, typeCompte, solde, devise } = body || {};
    accountNumber(numero);
    if (!TYPES.includes(typeCompte) || !CURRENCIES.includes(devise))
        throw new AppError(400, 'Type de compte ou devise invalide.');
    return { numero, typeCompte, solde: decimal(cents(solde)), devise };
}
function applyOperation(account, operation, amount) {
    if (!account) throw new AppError(404, 'Compte non trouvé.');
    if (account.statut === 'FERME') throw new AppError(409, 'Ce compte est fermé.');
    const before = cents(account.solde);
    let next = before;
    if (operation === 'CREDIT') {
        next += amount;
        if (next > MAX) throw new AppError(400, 'Plafond du compte dépassé.');
    } else if (operation === 'DEBIT') {
        if (amount > before) throw new AppError(400, 'Fonds insuffisants.');
        next -= amount;
    } else if (operation === 'FERMETURE') {
        if (before !== 0) throw new AppError(409, 'Le solde doit être à zéro avant de fermer le compte.');
    } else throw new AppError(400, 'Opération inconnue.');
    return { solde: decimal(next), statut: operation === 'FERMETURE' ? 'FERME' : 'ACTIF' };
}
module.exports = { TYPES, CURRENCIES, AppError, accountNumber, cents, decimal, newAccount, applyOperation };
