package sn.facture.portail.securite;

import java.util.EnumSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;

/**
 * La personne connectée, telle que le jeton OpenID Connect la décrit.
 * Pour une entreprise, le NINEA vient de SENTAX : la plateforme ne le saisit jamais.
 */
public record UtilisateurConnecte(
        String sujet,
        String identifiant,
        String nom,
        String ninea,
        String raisonSociale,
        Set<Role> roles) {

    public static UtilisateurConnecte depuis(Authentication auth) {
        Set<Role> roles = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(Role::lire)
                .flatMap(Optional::stream)
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(Role.class)));
        if (auth.getPrincipal() instanceof OidcUser oidc) {
            Map<String, Object> c = oidc.getClaims();
            String nom = oidc.getFullName() != null ? oidc.getFullName() : oidc.getPreferredUsername();
            return new UtilisateurConnecte(oidc.getSubject(),
                    oidc.getPreferredUsername() != null ? oidc.getPreferredUsername() : oidc.getSubject(),
                    nom, texte(c.get("ninea")), texte(c.get("raison_sociale")), roles);
        }
        return new UtilisateurConnecte(auth.getName(), auth.getName(), auth.getName(), null, null, roles);
    }

    private static String texte(Object o) {
        return o == null || o.toString().isBlank() ? null : o.toString().trim();
    }

    public Set<Espace> espaces() {
        return roles.stream().map(Role::espace)
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(Espace.class)));
    }

    public boolean estEntreprise() {
        return espaces().contains(Espace.ENTREPRISE);
    }

    public boolean a(Role role) {
        return roles.contains(role);
    }

    /** Rôle enregistré dans ref.utilisateur : le plus élevé de l'espace principal. */
    public Optional<Role> rolePrincipal() {
        return roles.stream().findFirst();
    }
}
