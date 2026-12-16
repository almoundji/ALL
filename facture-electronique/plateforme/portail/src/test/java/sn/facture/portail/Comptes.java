package sn.facture.portail;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;

import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OidcLoginRequestPostProcessor;
import sn.facture.portail.securite.Role;

/** Comptes fictifs utilisés par les tests, comme si Keycloak venait de les authentifier. */
public final class Comptes {

    public static final String BATIMENTS_NDIAYE = "005123456";
    public static final String DIAMANT_SUSPENDU = "007445566";
    public static final String SOCIETE_RADIEE = "003000111";
    public static final String NINEA_INCONNU = "009999999";

    private Comptes() {
    }

    public static OidcLoginRequestPostProcessor entreprise(String ninea, Role role) {
        return oidcLogin()
                .idToken(t -> t.subject("sentax-" + ninea + "-" + role.name())
                        .claim("preferred_username", "compte." + ninea)
                        .claim("name", "Awa Ndiaye")
                        .claim("ninea", ninea))
                .authorities(new SimpleGrantedAuthority(role.autorite()));
    }

    public static OidcLoginRequestPostProcessor agent(Role... roles) {
        SimpleGrantedAuthority[] a = new SimpleGrantedAuthority[roles.length];
        for (int i = 0; i < roles.length; i++) {
            a[i] = new SimpleGrantedAuthority(roles[i].autorite());
        }
        return oidcLogin()
                .idToken(t -> t.subject("dgid-" + roles[0].name())
                        .claim("preferred_username", roles[0].name().toLowerCase())
                        .claim("name", "Moussa Diop"))
                .authorities(a);
    }
}
