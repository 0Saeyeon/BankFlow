# BankFlow — Banking Account Management

BankFlow is a local, educational full-stack JavaScript application created by consolidating two earlier school projects: **Banque** (account-management interface) and **GestionComptesAPI** (Express/MySQL REST API). It combines the original account operations with a redesigned responsive dashboard and a transaction history.

> This application is a fictional banking simulator. It has no authentication, payment-network integration, or production banking security controls. Do not enter real banking or personal information. The server only listens on the local loopback address.

## Features

- Open, search, list, credit, debit and close accounts.
- Chequing, savings and TFSA (CELI) account types with CAD, USD and EUR.
- Dashboard with per-currency balances, 30-day cash flow and account-type breakdown.
- Filterable account list and transaction history.
- Account input validation, exact integer-cent arithmetic, nonnegative balances and a maximum balance respecting the SQL decimal column.
- Transactional SQL updates and row locking to protect concurrent balance changes; closure requires a zero balance and keeps transaction records.
- Parameterized SQL queries, HTTP error responses and private database configuration through environment variables.
- Local demonstration mode with fictional data, without a database.

The dashboard never adds different currencies together or performs currency conversion. Initial balances are recorded as opening operations, separate from subsequent credits and debits.


## Application Preview

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### Account Management
![Accounts](docs/screenshots/accounts.png)

### Banking Operations

| Create Account                                 | Credit Account                                 | Debit Account                                |
|------------------------------------------------|------------------------------------------------|----------------------------------------------|
| ![Create](docs/screenshots/create-account.png) | ![Credit](docs/screenshots/credit-account.png) | ![Debit](docs/screenshots/debit-account.png) |

### Transaction History
![Transactions](docs/screenshots/transactions.png)

### Input Validation
![Validation](docs/screenshots/validation.png)

### Responsive Mobile Design
<img src="docs/screenshots/mobile.png" width="308" alt="BankFlow mobile interface">


## Technology stack

| Layer           | Technology                              |
|-----------------|-----------------------------------------|
| Frontend        | HTML, CSS, JavaScript, Fetch API        |
| Backend         | Node.js, Express                        |
| Database        | MySQL-compatible SQL, mysql2            |
| Configuration   | dotenv                                  |
| Testing         | Node.js test runner, Postman collection |
| Version control | Git / GitHub                            |

## Run locally

### Prerequisites

- Node.js 20 or later and npm. The supplied tests were run with Node.js 24.
- For persistent storage: MySQL or MariaDB running locally (e.g., XAMPP).

### 1. Install dependencies

From the BankFlow folder:

```bash
npm ci
```

### 2. Quick demonstration (no database required)

```bash
npm run demo
```

Open <http://127.0.0.1:3000>. The six demo accounts and their transactions are stored in memory; any changes disappear when the server restarts.

### 3. Persistent MySQL / MariaDB mode

In your local database administration tool, run the following SQL files in order:

1. `db/schema.sql` — creates a new database named `bankflow_demo`, separate from the original school databases.
2. `db/demo-data.sql` — optional sample data for an empty BankFlow database.

Copy `.env.example` to `.env`, then enter your local database credentials. The database name defaults to `bankflow_demo` in the example file. Keep `.env` private and use a database user restricted to this schema where practical.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
notepad .env
npm start
```

Open <http://127.0.0.1:3000>. Stop the server with Ctrl+C. If port 3000 is occupied, change `PORT` in your private `.env`.

## REST API

The original endpoint names from GestionComptesAPI are retained. The alternate French credit/debit endpoint names from Banque are also accepted.

| Method | Endpoint                          | Purpose                                             |
|--------|-----------------------------------|-----------------------------------------------------|
| GET    | `/getAllAccounts`                 | List active and closed accounts                     |
| GET    | `/getAccount/:numero`             | Find a specific account                             |
| POST   | `/createAccount`                  | Open an account                                     |
| PUT    | `/creditAccount/:numero/:montant` | Credit an active account                            |
| PUT    | `/debitAccount/:numero/:montant`  | Debit an active account                             |
| DELETE | `/closeAccount/:numero`           | Mark a zero-balance account as closed               |
| GET    | `/getTransactions`                | List transaction history; optional `?numero=C-1001` |
| GET    | `/api/status`                     | Show local mode (demo or mysql)                     |

Example of a request body for opening an account:

```json
{
  "numero": "C-2001",
  "typeCompte": "Cheque",
  "solde": "100.00",
  "devise": "CAD"
}
```

Responses use HTTP 201 for creation, 400 for invalid input or insufficient funds, 404 for missing accounts and 409 for duplicates or incompatible account status. An included Postman collection provides example requests.

## Architecture

```mermaid
flowchart LR
 UI[HTML CSS JavaScript] --> API[Express REST API]
 API --> D[Domain validation]
 D --> M[(MySQL)]
 D --> R[In-memory demo store]
 M --> C[Accounts]
 M --> T[Transaction history]
```

```text
BankFlow/
├── public/             # Responsive interface
├── lib/                # Validation, data stores and demo records
├── db/                 # Schema and fictional seed SQL
├── test/               # Automated tests and Postman collection
├── server.js           # Express API routes
├── db.js               # MySQL connection configuration
├── .env.example
├── package.json
└── README.md
```

## Testing

```bash
npm test
```

The application was manually tested with MariaDB,
including account creation, deposits, withdrawals,
input validation, transaction history, account closure,
data persistence and responsive mobile layouts.

## Project status

Academic project adapted and extended for a web-development portfolio. It is intended for local learning and demonstration, not for real banking. Future work includes authentication, role-based access, live database integration tests and deployment safeguards.
