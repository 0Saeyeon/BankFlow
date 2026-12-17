-- New isolated demo database; never modifies Banque or GestionComptes.
CREATE DATABASE IF NOT EXISTS bankflow_demo
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bankflow_demo;

CREATE TABLE IF NOT EXISTS Compte (
    numero CHAR(6) PRIMARY KEY,
    typeCompte VARCHAR(7) NOT NULL,
    solde DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    devise CHAR(3) NOT NULL,
    statut VARCHAR(5) NOT NULL DEFAULT 'ACTIF',
    dateCreation DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_typeCompte CHECK (typeCompte IN ('Cheque','Epargne','CELI')),
    CONSTRAINT chk_devise CHECK (devise IN ('CAD','USD','EUR')),
    CONSTRAINT chk_solde CHECK (solde >= 0),
    CONSTRAINT chk_statut CHECK (statut IN ('ACTIF','FERME'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS Operation (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    numero CHAR(6) NOT NULL,
    type VARCHAR(10) NOT NULL,
    montant DECIMAL(10,2) NOT NULL,
    soldeApres DECIMAL(10,2) NOT NULL,
    devise CHAR(3) NOT NULL,
    dateOperation DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_operation_compte FOREIGN KEY (numero) REFERENCES Compte(numero),
    CONSTRAINT chk_type_operation CHECK (type IN ('OUVERTURE','CREDIT','DEBIT','FERMETURE')),
    CONSTRAINT chk_montant_operation CHECK (montant >= 0 AND soldeApres >= 0),
    INDEX idx_operation_compte_date (numero,dateOperation),
    INDEX idx_operation_date (dateOperation)
) ENGINE=InnoDB;
