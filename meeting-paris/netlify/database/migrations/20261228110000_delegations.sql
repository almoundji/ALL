-- Demandes de groupe : places et hébergement, traitées ensuite par l'équipe.
-- Membres de l'équipe, basés en France, qui suivent les délégations.
CREATE TABLE points_focaux (
  id text PRIMARY KEY, nom text NOT NULL, telephone text NOT NULL, courriel text NOT NULL,
  ville text NOT NULL, perimetre text NOT NULL DEFAULT '',
  autres_pays boolean NOT NULL DEFAULT false, -- reçoit par défaut les délégations d'autres pays
  cree_le timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX points_focaux_autres_pays ON points_focaux (autres_pays) WHERE autres_pays;

CREATE TABLE delegations (
  id text PRIMARY KEY,
  statut text NOT NULL DEFAULT 'nouvelle' CHECK (statut IN ('nouvelle','en_cours','confirmee','refusee')),
  genre text NOT NULL CHECK (genre IN ('france','pays')), -- section de France ou délégation d'un autre pays
  point_focal text REFERENCES points_focaux(id) ON DELETE SET NULL,
  delegation text NOT NULL, ville text NOT NULL, pays text NOT NULL,
  prenom text NOT NULL, nom text NOT NULL, courriel text NOT NULL, telephone text NOT NULL,
  personnes integer NOT NULL CHECK (personnes > 0),
  zone text CHECK (zone IN ('paris','banlieue','indifferent')), -- NULL : pas d'hébergement demandé
  lits integer, arrivee date, depart date,
  message text, consenti_le timestamptz NOT NULL DEFAULT now(), cree_le timestamptz NOT NULL DEFAULT now(),
  CHECK (zone IS NULL OR (lits > 0 AND lits <= personnes AND depart > arrivee))
);
