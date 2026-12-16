-- Environnement de développement uniquement : contribuables FICTIFS.
-- En production, ref.contribuable est une copie synchronisée du répertoire des NINEA de la DGID.
INSERT INTO ref.contribuable (ninea, raison_sociale, regime, statut, adresse, courriel) VALUES
  ('005123456', 'Bâtiments Ndiaye SARL',        'DGE', 'ACTIF',    'Dakar, Plateau',   'contact@batiments-ndiaye.example'),
  ('004987321', 'Teranga Distribution SA',      'DGE', 'ACTIF',    'Dakar, Hann',      'compta@teranga-distribution.example'),
  ('006345789', 'Sahel Services Informatiques', 'DME', 'ACTIF',    'Thiès',            'admin@sahel-si.example'),
  ('004112233', 'Ciments du Littoral SA',       'DGE', 'ACTIF',    'Rufisque',         'fiscal@ciments-littoral.example'),
  ('006001122', 'Clinique des Almadies',        'DME', 'ACTIF',    'Dakar, Almadies',  'direction@clinique-almadies.example'),
  ('007445566', 'Diamant Services',             'REEL','SUSPENDU', 'Dakar, Médina',    'diamant@services.example'),
  ('003000111', 'Ancienne Société Radiée',      'REEL','RADIE',    'Kaolack',          NULL);
