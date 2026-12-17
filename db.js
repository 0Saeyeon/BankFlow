'use strict';
require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');
function createPool() {
    if (!process.env.DB_USER || !process.env.DB_NAME)
        throw new Error('Configurez DB_USER et DB_NAME dans .env (voir .env.example).');
    return mysql.createPool({
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        timezone: 'Z',
        decimalNumbers: false
    });
}
module.exports = { createPool };
