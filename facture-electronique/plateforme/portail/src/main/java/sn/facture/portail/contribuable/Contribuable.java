package sn.facture.portail.contribuable;

/** Une entreprise du répertoire des NINEA (copie synchronisée depuis la DGID). */
public record Contribuable(String ninea, String raisonSociale, String regime, String statut) {

    public boolean actif() {
        return "ACTIF".equals(statut);
    }

    public boolean suspendu() {
        return "SUSPENDU".equals(statut);
    }

    public boolean radie() {
        return "RADIE".equals(statut);
    }
}
