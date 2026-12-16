package sn.facture.portail.securite;

import java.util.Optional;

/** Rôles de la plateforme, identiques au type ref.role_utilisateur de la base. */
public enum Role {
    ENTREPRISE_ADMIN(Espace.ENTREPRISE),
    ENTREPRISE_COMPTABLE(Espace.ENTREPRISE),
    ENTREPRISE_LECTEUR(Espace.ENTREPRISE),
    AGENT_DGID(Espace.DGID),
    CHEF_BRIGADE_DGID(Espace.DGID),
    SUPERVISEUR(Espace.SUPERVISION),
    EXPLOITANT(Espace.SUPERVISION);

    private final Espace espace;

    Role(Espace espace) {
        this.espace = espace;
    }

    public Espace espace() {
        return espace;
    }

    public String autorite() {
        return "ROLE_" + name();
    }

    /** Lit un nom de rôle venu du jeton ; ignore les rôles techniques de Keycloak. */
    public static Optional<Role> lire(String nom) {
        if (nom == null) {
            return Optional.empty();
        }
        String n = nom.startsWith("ROLE_") ? nom.substring(5) : nom;
        for (Role r : values()) {
            if (r.name().equals(n)) {
                return Optional.of(r);
            }
        }
        return Optional.empty();
    }
}
