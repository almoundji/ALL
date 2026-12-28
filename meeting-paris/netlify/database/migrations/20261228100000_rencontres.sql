-- Rendez-vous publics et gratuits du programme : un article de genre « rencontre », dont le stock est la jauge.
ALTER TABLE articles DROP CONSTRAINT articles_genre_check;
ALTER TABLE articles ADD CONSTRAINT articles_genre_check CHECK (genre IN ('place','pack','produit','rencontre'));
CREATE INDEX billets_place ON billets (place);
