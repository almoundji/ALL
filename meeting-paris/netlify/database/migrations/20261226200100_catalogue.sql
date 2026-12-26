-- Catalogue INITIAL. Prix (en centimes), quantités et contenus sont des hypothèses de travail,
-- à valider avec la finance puis à ajuster dans /admin. Ne pas modifier ce fichier une fois appliqué.

INSERT INTO reglages (cle, valeur) VALUES
  ('phase', '"annonce"'::jsonb), -- annonce (liste d'alerte), ouverte, fermee
  ('evenement', '{"date":null,"lieu":null,"adresse":null}'::jsonb),
  ('frais_port', '690'::jsonb);

INSERT INTO articles (id, genre, nom, prix, ordre, infos) VALUES
  ('reduit', 'place', 'Tarif réduit diaspora', 1500, 0, '{"texte":"Un nombre limité de places à prix réduit pour la diaspora."}'::jsonb),
  ('normal', 'place', 'Tarif normal', 2500, 1, '{"texte":"Accès à la salle, dans les places du tarif normal."}'::jsonb),
  ('vip', 'place', 'VIP', 10000, 2, '{"texte":"Places de l’espace VIP."}'::jsonb),
  ('pack-simple', 'pack', 'Billet seul', 0, 3, '{"texte":"Votre place, sans goodies.","contenu":[]}'::jsonb),
  ('pack-supporter', 'pack', 'Pack Supporter', 2000, 4, '{"texte":"T-shirt et bracelet du meeting.","contenu":[{"produit":"tshirt","nom":"T-shirt"},{"produit":"bracelet","nom":"Bracelet"}]}'::jsonb),
  ('pack-patriote', 'pack', 'Pack Patriote', 4500, 5, '{"texte":"T-shirt, casquette et écharpe du meeting.","contenu":[{"produit":"tshirt","nom":"T-shirt"},{"produit":"casquette","nom":"Casquette"},{"produit":"echarpe","nom":"Écharpe"}]}'::jsonb),
  ('tshirt', 'produit', 'T-shirt du meeting', 2000, 6, '{"texte":"T-shirt vert, logo sur la poitrine.","dessin":"tshirt","famille":"Textile","tailles":true}'::jsonb),
  ('polo', 'produit', 'Polo Patriote', 3000, 7, '{"texte":"Polo blanc à col vert, logo côté cœur.","dessin":"polo","famille":"Textile","tailles":true}'::jsonb),
  ('casquette', 'produit', 'Casquette', 1500, 8, '{"texte":"Casquette rouge, taille réglable.","dessin":"casquette","famille":"Accessoires"}'::jsonb),
  ('echarpe', 'produit', 'Écharpe', 1500, 9, '{"texte":"Écharpe de supporter aux couleurs du parti.","dessin":"echarpe","famille":"Accessoires"}'::jsonb),
  ('drapeau', 'produit', 'Drapeau', 1000, 10, '{"texte":"Drapeau à agiter, avec sa hampe.","dessin":"drapeau","famille":"Accessoires"}'::jsonb),
  ('bracelet', 'produit', 'Bracelet', 500, 11, '{"texte":"Bracelet en silicone vert et rouge.","dessin":"bracelet","famille":"Accessoires"}'::jsonb),
  ('sac', 'produit', 'Sac en toile', 1000, 12, '{"texte":"Sac en toile écrue, imprimé une face.","dessin":"sac","famille":"Quotidien"}'::jsonb),
  ('mug', 'produit', 'Mug', 1200, 13, '{"texte":"Mug en céramique, intérieur vert.","dessin":"mug","famille":"Quotidien"}'::jsonb);

INSERT INTO stocks (sku, article, taille, capacite, ordre) VALUES
  ('reduit', 'reduit', NULL, 800, 0),
  ('normal', 'normal', NULL, 3000, 1),
  ('vip', 'vip', NULL, 200, 2),
  ('tshirt:S', 'tshirt', 'S', 400, 3),
  ('tshirt:M', 'tshirt', 'M', 400, 4),
  ('tshirt:L', 'tshirt', 'L', 400, 5),
  ('tshirt:XL', 'tshirt', 'XL', 400, 6),
  ('tshirt:XXL', 'tshirt', 'XXL', 400, 7),
  ('polo:S', 'polo', 'S', 400, 8),
  ('polo:M', 'polo', 'M', 400, 9),
  ('polo:L', 'polo', 'L', 400, 10),
  ('polo:XL', 'polo', 'XL', 400, 11),
  ('polo:XXL', 'polo', 'XXL', 400, 12),
  ('casquette', 'casquette', NULL, 1000, 13),
  ('echarpe', 'echarpe', NULL, 1000, 14),
  ('drapeau', 'drapeau', NULL, 1000, 15),
  ('bracelet', 'bracelet', NULL, 1000, 16),
  ('sac', 'sac', NULL, 1000, 17),
  ('mug', 'mug', NULL, 1000, 18);
