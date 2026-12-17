'use strict';
const { AppError, cents, decimal, applyOperation } = require('./domain');
const COLUMNS = 'numero, typeCompte, devise, solde, statut, dateCreation';
function createMysqlStore(pool) {
    async function transaction(work) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();
            const result = await work(conn);
            await conn.commit();
            return result;
        } catch (error) {
            await conn.rollback();
            if (error.code === 'ER_DUP_ENTRY') throw new AppError(409, 'Compte déjà existant.');
            throw error;
        } finally { conn.release(); }
    }
    async function record(conn, account, type, amount) {
        await conn.execute(
            'INSERT INTO Operation (numero, type, montant, soldeApres, devise, dateOperation) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            [account.numero, type, decimal(amount), account.solde, account.devise]
        );
    }
    async function select(conn, numero, lock = false) {
        const [rows] = await conn.execute(
            'SELECT '+COLUMNS+' FROM Compte WHERE numero = ?'+(lock ? ' FOR UPDATE' : ''), [numero]);
        return rows[0] || null;
    }
    return {
        async list() {
            const [rows] = await pool.query('SELECT '+COLUMNS+' FROM Compte ORDER BY numero');
            return rows;
        },
        async get(numero) { return select(pool, numero); },
        async history(numero) {
            const [rows] = numero
                ? await pool.execute('SELECT id, numero, type, montant, soldeApres, devise, dateOperation FROM Operation WHERE numero = ? ORDER BY dateOperation DESC, id DESC', [numero])
                : await pool.query('SELECT id, numero, type, montant, soldeApres, devise, dateOperation FROM Operation ORDER BY dateOperation DESC, id DESC');
            return rows;
        },
        async create(data) {
            return transaction(async conn => {
                await conn.execute('INSERT INTO Compte (numero, typeCompte, solde, devise, dateCreation) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())',
                    [data.numero, data.typeCompte, data.solde, data.devise]);
                const account = await select(conn, data.numero);
                await record(conn, account, 'OUVERTURE', cents(data.solde));
                return account;
            });
        },
        async operate(numero, operation, amount = 0) {
            return transaction(async conn => {
                const account = await select(conn, numero, true);
                const changes = applyOperation(account, operation, amount);
                await conn.execute('UPDATE Compte SET solde = ?, statut = ? WHERE numero = ?',
                    [changes.solde, changes.statut, numero]);
                const updated = { ...account, ...changes };
                await record(conn, updated, operation, amount);
                return updated;
            });
        }
    };
}
module.exports = { createMysqlStore };
