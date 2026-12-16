package sn.facture.portail.securite;

/** Les trois espaces de la plateforme, chacun avec son écran d'accueil. */
public enum Espace {
    ENTREPRISE("Mon entreprise"),
    DGID("DGID"),
    SUPERVISION("Supervision");

    private final String libelle;

    Espace(String libelle) {
        this.libelle = libelle;
    }

    public String libelle() {
        return libelle;
    }
}
