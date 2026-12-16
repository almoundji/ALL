-- =====================================================================
-- Plateforme nationale de facture électronique — schéma de base de données
-- Prototype non officiel. PostgreSQL 16.
-- Conventions : montants en FCFA (numeric 18,2), horodatages en UTC (timestamptz),
-- NINEA en texte. Les tables à fort volume sont partitionnées par mois.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA ref;     -- référentiels : contribuables, utilisateurs, logiciels, règles
CREATE SCHEMA fact;    -- registre des factures
CREATE SCHEMA decl;    -- déclarations, paiements, crédit de TVA
CREATE SCHEMA ctrl;    -- alertes et contrôles DGID
CREATE SCHEMA integ;   -- échanges avec SENTAX et publication d'événements
CREATE SCHEMA audit;   -- journal infalsifiable

-- ---------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------
CREATE TYPE ref.regime_fiscal   AS ENUM ('DGE', 'DME', 'REEL', 'CGU', 'AUTRE');
CREATE TYPE ref.statut_contrib  AS ENUM ('ACTIF', 'SUSPENDU', 'RADIE');
CREATE TYPE ref.role_utilisateur AS ENUM ('ENTREPRISE_ADMIN', 'ENTREPRISE_COMPTABLE', 'ENTREPRISE_LECTEUR',
                                          'AGENT_DGID', 'CHEF_BRIGADE_DGID', 'SUPERVISEUR', 'EXPLOITANT');
CREATE TYPE fact.type_document  AS ENUM ('FACTURE', 'AVOIR');
CREATE TYPE fact.statut_reception AS ENUM ('EN_ATTENTE', 'ACCEPTEE', 'ACCEPTEE_AUTO', 'CONTESTEE');
CREATE TYPE fact.canal          AS ENUM ('WEB', 'API', 'MOBILE');
CREATE TYPE decl.statut_declaration AS ENUM ('BROUILLON', 'DEPOSEE', 'PAYEE', 'CREDIT_DEMANDE');
CREATE TYPE decl.statut_paiement AS ENUM ('INITIE', 'CONFIRME', 'ECHOUE');
CREATE TYPE decl.statut_remboursement AS ENUM ('DEPOSEE', 'EN_CONTROLE', 'PIECES_DEMANDEES', 'APPROUVEE', 'REJETEE', 'PAYEE');
CREATE TYPE ctrl.statut_alerte  AS ENUM ('OUVERTE', 'EN_CONTROLE', 'CLASSEE');
CREATE TYPE integ.statut_envoi  AS ENUM ('EN_ATTENTE', 'ENVOYE', 'ERREUR');

-- ---------------------------------------------------------------------
-- Référentiels
-- ---------------------------------------------------------------------
CREATE TABLE ref.contribuable (
    ninea            text PRIMARY KEY CHECK (ninea ~ '^[0-9]{7,9}$'),
    raison_sociale   text NOT NULL,
    regime           ref.regime_fiscal NOT NULL,
    statut           ref.statut_contrib NOT NULL DEFAULT 'ACTIF',
    adresse          text,
    telephone        text,
    courriel         text,
    acceptation_auto boolean NOT NULL DEFAULT false,   -- accepte automatiquement les factures reçues
    maj_depuis_dgid  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ref.utilisateur (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sujet_sentax  text UNIQUE NOT NULL,                -- identifiant OpenID Connect fédéré avec SENTAX
    ninea         text REFERENCES ref.contribuable,    -- vide pour les agents de la DGID
    role          ref.role_utilisateur NOT NULL,
    nom           text NOT NULL,
    actif         boolean NOT NULL DEFAULT true,
    cree_le       timestamptz NOT NULL DEFAULT now(),
    CHECK ((role::text LIKE 'ENTREPRISE%') = (ninea IS NOT NULL))
);

CREATE TABLE ref.logiciel (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    editeur         text NOT NULL,
    nom             text NOT NULL,
    prestataire_certifie boolean NOT NULL DEFAULT false,
    client_id_oauth text UNIQUE NOT NULL,
    certificat_mtls text,                              -- certificat client pour les appels d'API
    actif           boolean NOT NULL DEFAULT true
);

-- Règles de validation paramétrables (taux, seuils, contrôles actifs)
CREATE TABLE ref.regle (
    code        text NOT NULL,
    version     int  NOT NULL,
    description text NOT NULL,
    active      boolean NOT NULL DEFAULT true,
    parametres  jsonb NOT NULL DEFAULT '{}',
    valide_du   date NOT NULL,
    valide_au   date,
    PRIMARY KEY (code, version)
);

-- ---------------------------------------------------------------------
-- Registre des factures (partitionné par mois de date d'émission)
-- ---------------------------------------------------------------------

-- Numérotation fiscale sans trou, par vendeur et par année
CREATE TABLE fact.sequence_numero (
    ninea          text REFERENCES ref.contribuable,
    annee          int,
    dernier_numero bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (ninea, annee)
);

CREATE TABLE fact.facture (
    id                    uuid NOT NULL DEFAULT gen_random_uuid(),
    date_emission         date NOT NULL,
    numero_fiscal         text NOT NULL,             -- SN-AAAA-NINEA-séquence
    type_document         fact.type_document NOT NULL,
    facture_origine_id    uuid,                       -- pour un avoir
    facture_origine_date  date,
    ninea_vendeur         text NOT NULL REFERENCES ref.contribuable,
    ninea_client          text REFERENCES ref.contribuable,   -- vide pour une vente à un particulier
    numero_interne        text NOT NULL,             -- numéro dans le logiciel du vendeur
    devise                char(3) NOT NULL DEFAULT 'XOF',
    total_ht              numeric(18,2) NOT NULL,
    total_tva             numeric(18,2) NOT NULL,
    total_ttc             numeric(18,2) NOT NULL,
    canal                 fact.canal NOT NULL,
    logiciel_id           uuid REFERENCES ref.logiciel,
    valide_le             timestamptz NOT NULL DEFAULT now(),
    statut_reception      fact.statut_reception NOT NULL DEFAULT 'EN_ATTENTE',
    empreinte             bytea NOT NULL,             -- SHA-256 du document canonique
    empreinte_precedente  bytea,                      -- chaînage par vendeur
    signature             bytea NOT NULL,             -- cachet ECDSA de la plateforme (HSM)
    archive_uri           text,                       -- XML et PDF dans le stockage objet (WORM)
    PRIMARY KEY (id, date_emission),
    CHECK (total_ttc = total_ht + total_tva),
    CHECK (ninea_client IS NULL OR ninea_client <> ninea_vendeur),
    CHECK ((type_document = 'AVOIR') = (facture_origine_id IS NOT NULL)),
    CHECK (type_document = 'AVOIR' OR total_ht >= 0),
    FOREIGN KEY (facture_origine_id, facture_origine_date) REFERENCES fact.facture (id, date_emission)
) PARTITION BY RANGE (date_emission);

CREATE INDEX ON fact.facture (ninea_vendeur, date_emission);
CREATE INDEX ON fact.facture (ninea_client, date_emission) WHERE ninea_client IS NOT NULL;
CREATE INDEX ON fact.facture (ninea_client, statut_reception) WHERE statut_reception = 'EN_ATTENTE';

-- Index global (non partitionné) : unicité du numéro fiscal et détection des doublons
CREATE TABLE fact.index_facture (
    numero_fiscal  text PRIMARY KEY,
    ninea_vendeur  text NOT NULL,
    numero_interne text NOT NULL,
    facture_id     uuid NOT NULL,
    date_emission  date NOT NULL,
    UNIQUE (ninea_vendeur, numero_interne)
);

CREATE TABLE fact.ligne (
    facture_id      uuid NOT NULL,
    date_emission   date NOT NULL,
    numero_ligne    int  NOT NULL,
    designation     text NOT NULL,
    quantite        numeric(18,4) NOT NULL,
    prix_unitaire_ht numeric(18,2) NOT NULL,
    taux_tva        numeric(5,2) NOT NULL CHECK (taux_tva IN (0, 10, 18)),  -- taux en vigueur, à confirmer par la règle TAUX_TVA
    montant_ht      numeric(18,2) NOT NULL,
    montant_tva     numeric(18,2) NOT NULL,
    PRIMARY KEY (facture_id, date_emission, numero_ligne),
    FOREIGN KEY (facture_id, date_emission) REFERENCES fact.facture (id, date_emission)
) PARTITION BY RANGE (date_emission);

CREATE TABLE fact.evenement (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    horodatage    timestamptz NOT NULL DEFAULT now(),
    facture_id    uuid NOT NULL,
    date_emission date NOT NULL,
    type          text NOT NULL CHECK (type IN ('VALIDEE', 'RECUE', 'ACCEPTEE', 'ACCEPTEE_AUTO', 'CONTESTEE',
                                                 'CORRIGEE_PAR_AVOIR', 'TRANSMISE_SENTAX', 'NOTEE_RISQUE')),
    acteur        text NOT NULL,                     -- utilisateur, logiciel ou service
    details       jsonb NOT NULL DEFAULT '{}',
    PRIMARY KEY (id, horodatage)
) PARTITION BY RANGE (horodatage);
CREATE INDEX ON fact.evenement (facture_id);

-- Rejets : rien n'entre au registre, mais le motif est gardé pour les statistiques
CREATE TABLE fact.rejet (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    horodatage    timestamptz NOT NULL DEFAULT now(),
    ninea_vendeur text,
    canal         fact.canal NOT NULL,
    code_motif    text NOT NULL,                     -- ex. NINEA_CLIENT_INCONNU, DOUBLON, TOTAL_INCOHERENT
    message       text NOT NULL,
    empreinte_requete bytea,
    PRIMARY KEY (id, horodatage)
) PARTITION BY RANGE (horodatage);

-- Ancrage journalier : racine de Merkle des empreintes du jour, signée et publiée
CREATE TABLE fact.ancrage_journalier (
    jour          date PRIMARY KEY,
    nb_factures   bigint NOT NULL,
    racine_merkle bytea NOT NULL,
    signature     bytea NOT NULL,
    publie_le     timestamptz
);

-- Une facture validée ne change plus : seul le statut de réception évolue
CREATE FUNCTION fact.interdire_modification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Suppression interdite : le registre est en ajout seul';
    END IF;
    IF (to_jsonb(NEW) - 'statut_reception' - 'archive_uri') <> (to_jsonb(OLD) - 'statut_reception' - 'archive_uri') THEN
        RAISE EXCEPTION 'Facture % immuable : émettre un avoir', OLD.numero_fiscal;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER facture_immuable BEFORE UPDATE OR DELETE ON fact.facture
    FOR EACH ROW EXECUTE FUNCTION fact.interdire_modification();

CREATE FUNCTION fact.ajout_seul() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Table % en ajout seul', TG_TABLE_NAME;
END $$;
CREATE TRIGGER ligne_ajout_seul BEFORE UPDATE OR DELETE ON fact.ligne
    FOR EACH ROW EXECUTE FUNCTION fact.ajout_seul();
CREATE TRIGGER evenement_ajout_seul BEFORE UPDATE OR DELETE ON fact.evenement
    FOR EACH ROW EXECUTE FUNCTION fact.ajout_seul();

-- Attribue le prochain numéro fiscal (verrou de ligne : pas de trou, pas de doublon)
CREATE FUNCTION fact.prochain_numero(p_ninea text, p_date date) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n bigint; a int := extract(year FROM p_date);
BEGIN
    INSERT INTO fact.sequence_numero (ninea, annee, dernier_numero) VALUES (p_ninea, a, 1)
    ON CONFLICT (ninea, annee) DO UPDATE SET dernier_numero = fact.sequence_numero.dernier_numero + 1
    RETURNING dernier_numero INTO n;
    RETURN format('SN-%s-%s-%s', a, p_ninea, lpad(n::text, 8, '0'));
END $$;

-- ---------------------------------------------------------------------
-- Déclarations, paiements et crédit de TVA
-- ---------------------------------------------------------------------
CREATE TABLE decl.declaration_tva (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ninea             text NOT NULL REFERENCES ref.contribuable,
    periode           date NOT NULL CHECK (extract(day FROM periode) = 1),   -- premier jour du mois
    tva_collectee     numeric(18,2) NOT NULL,       -- pré-remplie depuis les factures émises
    tva_deductible    numeric(18,2) NOT NULL,       -- pré-remplie depuis les factures reçues acceptées
    credit_anterieur  numeric(18,2) NOT NULL DEFAULT 0,
    ajustements       numeric(18,2) NOT NULL DEFAULT 0,  -- saisis et justifiés par l'entreprise
    tva_due           numeric(18,2) GENERATED ALWAYS AS
                      (greatest(tva_collectee - tva_deductible - credit_anterieur + ajustements, 0)) STORED,
    credit            numeric(18,2) GENERATED ALWAYS AS
                      (greatest(tva_deductible + credit_anterieur - tva_collectee - ajustements, 0)) STORED,
    statut            decl.statut_declaration NOT NULL DEFAULT 'BROUILLON',
    reference_sentax  text UNIQUE,
    deposee_le        timestamptz,
    UNIQUE (ninea, periode)
);

CREATE TABLE decl.paiement (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    declaration_id    uuid NOT NULL REFERENCES decl.declaration_tva,
    montant           numeric(18,2) NOT NULL CHECK (montant > 0),
    moyen             text NOT NULL CHECK (moyen IN ('VIREMENT', 'MOBILE_MONEY', 'CARTE')),
    reference_externe text UNIQUE,
    statut            decl.statut_paiement NOT NULL DEFAULT 'INITIE',
    initie_le         timestamptz NOT NULL DEFAULT now(),
    confirme_le       timestamptz
);

CREATE TABLE decl.demande_remboursement (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ninea              text NOT NULL REFERENCES ref.contribuable,
    declaration_id     uuid NOT NULL REFERENCES decl.declaration_tva,
    montant_demande    numeric(18,2) NOT NULL CHECK (montant_demande > 0),
    montant_accorde    numeric(18,2),
    score_risque       numeric(5,2),                -- 0 à 100, calculé par le service d'analyse
    statut             decl.statut_remboursement NOT NULL DEFAULT 'DEPOSEE',
    deposee_le         timestamptz NOT NULL DEFAULT now(),
    decidee_par        uuid REFERENCES ref.utilisateur,
    decidee_le         timestamptz,
    numero_certificat  text UNIQUE,                 -- certificat de détaxe (CD-...)
    echeance_paiement  date,                        -- décision + 15 jours
    CHECK (montant_accorde IS NULL OR montant_accorde <= montant_demande),
    CHECK (statut NOT IN ('APPROUVEE', 'PAYEE') OR numero_certificat IS NOT NULL)
);
CREATE UNIQUE INDEX une_demande_ouverte_par_declaration ON decl.demande_remboursement (declaration_id)
    WHERE statut NOT IN ('REJETEE');

-- ---------------------------------------------------------------------
-- Alertes et contrôles DGID
-- ---------------------------------------------------------------------
CREATE TABLE ctrl.alerte (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ninea       text NOT NULL REFERENCES ref.contribuable,
    type        text NOT NULL,                      -- ECART_TVA, FACTURE_FICTIVE, CARROUSEL, NINEA_INACTIF...
    score       numeric(5,2) NOT NULL,
    statut      ctrl.statut_alerte NOT NULL DEFAULT 'OUVERTE',
    details     jsonb NOT NULL DEFAULT '{}',        -- factures en cause, montants, explication du modèle
    cree_le     timestamptz NOT NULL DEFAULT now(),
    traitee_par uuid REFERENCES ref.utilisateur
);
CREATE INDEX ON ctrl.alerte (statut, score DESC);

CREATE TABLE ctrl.controle (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    alerte_id   uuid REFERENCES ctrl.alerte,
    ninea       text NOT NULL REFERENCES ref.contribuable,
    agent_id    uuid NOT NULL REFERENCES ref.utilisateur,
    ouvert_le   timestamptz NOT NULL DEFAULT now(),
    clos_le     timestamptz,
    conclusion  text,
    redressement numeric(18,2)
);

-- ---------------------------------------------------------------------
-- Intégration : table d'envoi (outbox) et file SENTAX (mode dégradé)
-- ---------------------------------------------------------------------
CREATE TABLE integ.outbox (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    agregat     text NOT NULL,                      -- facture, declaration, remboursement...
    agregat_id  uuid NOT NULL,
    type        text NOT NULL,                      -- nom de l'événement Kafka
    payload     jsonb NOT NULL,
    cree_le     timestamptz NOT NULL DEFAULT now(),
    publie_le   timestamptz
);
CREATE INDEX outbox_a_publier ON integ.outbox (id) WHERE publie_le IS NULL;

CREATE TABLE integ.envoi_sentax (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type                text NOT NULL CHECK (type IN ('DECLARATION', 'PAIEMENT', 'REMBOURSEMENT', 'SYNTHESE_FACTURES')),
    objet_id            uuid NOT NULL,
    payload             jsonb NOT NULL,
    statut              integ.statut_envoi NOT NULL DEFAULT 'EN_ATTENTE',
    tentatives          int NOT NULL DEFAULT 0,
    prochaine_tentative timestamptz NOT NULL DEFAULT now(),
    derniere_erreur     text,
    accuse_sentax       text
);
CREATE INDEX envoi_a_faire ON integ.envoi_sentax (prochaine_tentative) WHERE statut <> 'ENVOYE';

-- ---------------------------------------------------------------------
-- Journal d'audit infalsifiable (chaîné par empreinte)
-- ---------------------------------------------------------------------
CREATE TABLE audit.journal (
    id                   bigint GENERATED ALWAYS AS IDENTITY,
    horodatage           timestamptz NOT NULL DEFAULT clock_timestamp(),
    acteur               text NOT NULL,
    action               text NOT NULL,             -- CONSULTATION, DECISION, EXPORT, CHANGEMENT_REGLE...
    objet                text NOT NULL,
    objet_id             text,
    adresse_ip           inet,
    details              jsonb NOT NULL DEFAULT '{}',
    empreinte_precedente bytea,
    empreinte            bytea NOT NULL,
    PRIMARY KEY (id, horodatage)
) PARTITION BY RANGE (horodatage);

-- L'empreinte ne doit pas dépendre du fuseau horaire de la session : l'horodatage est écrit en UTC.
CREATE FUNCTION audit.horodatage_canonique(h timestamptz) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT to_char(h AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
$$;

CREATE FUNCTION audit.chainer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prec bytea;
BEGIN
    PERFORM pg_advisory_xact_lock(424242);           -- un seul écrivain à la fois sur la chaîne
    SELECT empreinte INTO prec FROM audit.journal ORDER BY horodatage DESC, id DESC LIMIT 1;
    NEW.empreinte_precedente := prec;
    NEW.empreinte := digest(coalesce(prec, '') || convert_to(
        concat_ws('|', audit.horodatage_canonique(NEW.horodatage), NEW.acteur, NEW.action, NEW.objet, NEW.objet_id,
                  NEW.details::text), 'UTF8'), 'sha256');
    RETURN NEW;
END $$;
CREATE TRIGGER journal_chainer BEFORE INSERT ON audit.journal
    FOR EACH ROW EXECUTE FUNCTION audit.chainer();
CREATE TRIGGER journal_ajout_seul BEFORE UPDATE OR DELETE ON audit.journal
    FOR EACH ROW EXECUTE FUNCTION fact.ajout_seul();

-- ---------------------------------------------------------------------
-- Partitions mensuelles (à lancer chaque mois par l'ordonnanceur, 3 mois à l'avance)
-- ---------------------------------------------------------------------
CREATE FUNCTION fact.creer_partitions(p_mois date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d date := date_trunc('month', p_mois); f date := d + interval '1 month'; s text := to_char(d, 'YYYY_MM');
BEGIN
    EXECUTE format('CREATE TABLE IF NOT EXISTS fact.facture_%s PARTITION OF fact.facture FOR VALUES FROM (%L) TO (%L)', s, d, f);
    EXECUTE format('CREATE TABLE IF NOT EXISTS fact.ligne_%s PARTITION OF fact.ligne FOR VALUES FROM (%L) TO (%L)', s, d, f);
    EXECUTE format('CREATE TABLE IF NOT EXISTS fact.evenement_%s PARTITION OF fact.evenement FOR VALUES FROM (%L) TO (%L)', s, d, f);
    EXECUTE format('CREATE TABLE IF NOT EXISTS fact.rejet_%s PARTITION OF fact.rejet FOR VALUES FROM (%L) TO (%L)', s, d, f);
    EXECUTE format('CREATE TABLE IF NOT EXISTS audit.journal_%s PARTITION OF audit.journal FOR VALUES FROM (%L) TO (%L)', s, d, f);
END $$;

-- ---------------------------------------------------------------------
-- Vue DGID : TVA facturée contre TVA déclarée, par contribuable et par mois
-- ---------------------------------------------------------------------
CREATE VIEW ctrl.v_ecart_tva AS
WITH facturee AS (
    SELECT ninea_vendeur AS ninea, date_trunc('month', date_emission)::date AS periode, sum(total_tva) AS tva_facturee
    FROM fact.facture GROUP BY 1, 2
)
SELECT f.ninea, c.raison_sociale, f.periode, f.tva_facturee,
       d.tva_collectee AS tva_declaree,
       f.tva_facturee - coalesce(d.tva_collectee, 0) AS ecart,
       d.statut AS statut_declaration
FROM facturee f
JOIN ref.contribuable c USING (ninea)
LEFT JOIN decl.declaration_tva d ON d.ninea = f.ninea AND d.periode = f.periode;

-- ---------------------------------------------------------------------
-- Droits : les services n'ont que ce dont ils ont besoin
-- ---------------------------------------------------------------------
CREATE ROLE svc_emission NOLOGIN;
CREATE ROLE svc_dgid_lecture NOLOGIN;
GRANT USAGE ON SCHEMA ref, fact, integ, audit TO svc_emission;
GRANT SELECT ON ALL TABLES IN SCHEMA ref TO svc_emission;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA fact TO svc_emission;
GRANT UPDATE (statut_reception, archive_uri) ON fact.facture TO svc_emission;
GRANT UPDATE ON fact.sequence_numero TO svc_emission;
GRANT INSERT ON integ.outbox, audit.journal TO svc_emission;
GRANT USAGE ON SCHEMA ref, fact, decl, ctrl TO svc_dgid_lecture;
GRANT SELECT ON ALL TABLES IN SCHEMA ref, fact, decl, ctrl TO svc_dgid_lecture;
