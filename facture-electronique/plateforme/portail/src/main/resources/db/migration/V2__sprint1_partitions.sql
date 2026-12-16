-- Sprint 1 : partitions du journal d'audit (et des tables de factures) pour le mois en cours
-- et les trois suivants. Le planificateur du portail les prolonge ensuite chaque jour.
SELECT fact.creer_partitions((date_trunc('month', now()) + make_interval(months => m))::date)
FROM generate_series(0, 3) AS m;

-- Vérification du journal d'audit : renvoie les lignes dont l'empreinte ne correspond plus
-- à leur contenu ou au maillon précédent. Une chaîne intacte ne renvoie rien.
CREATE FUNCTION audit.verifier_chaine() RETURNS TABLE (id bigint, horodatage timestamptz, anomalie text)
LANGUAGE sql STABLE AS $$
    WITH ordonne AS (
        SELECT j.id, j.horodatage, j.empreinte, j.empreinte_precedente,
               lag(j.empreinte) OVER (ORDER BY j.horodatage, j.id) AS precedente_attendue,
               digest(coalesce(lag(j.empreinte) OVER (ORDER BY j.horodatage, j.id), '') || convert_to(
                   concat_ws('|', audit.horodatage_canonique(j.horodatage), j.acteur, j.action, j.objet, j.objet_id,
                             j.details::text), 'UTF8'), 'sha256') AS empreinte_calculee
        FROM audit.journal j
    )
    SELECT o.id, o.horodatage,
           CASE WHEN o.empreinte <> o.empreinte_calculee THEN 'contenu modifié'
                ELSE 'maillon précédent incohérent' END
    FROM ordonne o
    WHERE o.empreinte <> o.empreinte_calculee
       OR o.empreinte_precedente IS DISTINCT FROM o.precedente_attendue
$$;
