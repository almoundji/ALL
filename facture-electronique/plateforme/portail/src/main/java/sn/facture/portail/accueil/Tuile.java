package sn.facture.portail.accueil;

/**
 * Une tuile de l'écran d'accueil, sur le modèle des écrans à tuiles de Fiori.
 * Une tuile prévue pour un sprint futur s'affiche, mais reste inactive avec son numéro de sprint.
 *
 * @param lien    adresse de l'écran, vide tant que l'écran n'existe pas
 * @param sprint  sprint qui livre l'écran
 * @param note    message affiché sous la tuile (par exemple « compte suspendu »), ou null
 */
public record Tuile(String id, String titre, String description, String icone, String lien, int sprint,
                    boolean bloquee, String note) {

    public boolean disponible() {
        return !bloquee && lien != null && sprint <= Catalogue.SPRINT_LIVRE;
    }

    public Tuile bloquer(String motif) {
        return new Tuile(id, titre, description, icone, lien, sprint, true, motif);
    }
}
