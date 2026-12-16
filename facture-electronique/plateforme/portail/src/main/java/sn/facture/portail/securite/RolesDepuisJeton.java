package sn.facture.portail.securite;

import java.util.Collection;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.authority.mapping.GrantedAuthoritiesMapper;
import org.springframework.security.oauth2.core.oidc.user.OidcUserAuthority;

/** Transforme la revendication « roles » du jeton en autorisations Spring Security. */
public class RolesDepuisJeton implements GrantedAuthoritiesMapper {

    @Override
    public Collection<? extends GrantedAuthority> mapAuthorities(Collection<? extends GrantedAuthority> autorites) {
        Set<GrantedAuthority> resultat = new HashSet<>();
        for (GrantedAuthority a : autorites) {
            if (a instanceof OidcUserAuthority oidc) {
                Object roles = oidc.getIdToken().getClaims().get("roles");
                if (roles == null && oidc.getUserInfo() != null) {
                    roles = oidc.getUserInfo().getClaims().get("roles");
                }
                if (roles instanceof Collection<?> liste) {
                    liste.stream().map(String::valueOf).map(Role::lire).flatMap(Optional::stream)
                            .map(r -> new SimpleGrantedAuthority(r.autorite())).forEach(resultat::add);
                }
            }
        }
        return resultat;
    }
}
