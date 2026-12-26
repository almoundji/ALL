CREATE TABLE reglages (cle text PRIMARY KEY, valeur jsonb NOT NULL);

CREATE TABLE articles (
    id text PRIMARY KEY, genre text NOT NULL CHECK (genre IN ('place','pack','produit')),
    nom text NOT NULL, prix integer NOT NULL CHECK (prix >= 0), actif boolean NOT NULL DEFAULT true,
    ordre integer NOT NULL, infos jsonb NOT NULL);

CREATE TABLE stocks (
    sku text PRIMARY KEY, article text NOT NULL REFERENCES articles(id), taille text,
    capacite integer NOT NULL CHECK (capacite >= 0),
    reserve integer NOT NULL DEFAULT 0 CHECK (reserve >= 0),
    vendu integer NOT NULL DEFAULT 0 CHECK (vendu >= 0), ordre integer NOT NULL);

CREATE TABLE commandes (
    id text PRIMARY KEY, jeton text NOT NULL,
    statut text NOT NULL CHECK (statut IN ('en_attente','payee','expiree','remboursee')),
    prenom text NOT NULL, nom text NOT NULL, courriel text NOT NULL, telephone text,
    livraison text NOT NULL, adresse jsonb, lignes jsonb NOT NULL, skus jsonb NOT NULL,
    frais_port integer NOT NULL, total integer NOT NULL, consenti_le timestamptz NOT NULL,
    session_stripe text, paiement text, surbooking boolean NOT NULL DEFAULT false,
    cree_le timestamptz NOT NULL DEFAULT now(), expire_le timestamptz NOT NULL,
    payee_le timestamptz, courriel_le timestamptz, traitee_le timestamptz);

CREATE INDEX commandes_statut ON commandes (statut, expire_le);

CREATE INDEX commandes_paiement ON commandes (paiement);

CREATE TABLE billets (
    id text PRIMARY KEY, commande text NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    place text NOT NULL, pack text NOT NULL, taille text, porteur text NOT NULL,
    annule boolean NOT NULL DEFAULT false, entre_le timestamptz);

CREATE INDEX billets_commande ON billets (commande);

CREATE TABLE inscrits (
    courriel text PRIMARY KEY, prenom text NOT NULL, consenti_le timestamptz NOT NULL DEFAULT now());

CREATE TABLE limites (
    cle text NOT NULL, fenetre bigint NOT NULL, n integer NOT NULL, PRIMARY KEY (cle, fenetre));
