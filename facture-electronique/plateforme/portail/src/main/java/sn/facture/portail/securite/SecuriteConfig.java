package sn.facture.portail.securite;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.util.UriComponentsBuilder;
import sn.facture.portail.PlateformeProprietes;

@Configuration
public class SecuriteConfig {

    private static final String[] ROLES_ENTREPRISE = {"ENTREPRISE_ADMIN", "ENTREPRISE_COMPTABLE", "ENTREPRISE_LECTEUR"};
    private static final String[] ROLES_DGID = {"AGENT_DGID", "CHEF_BRIGADE_DGID"};
    private static final String[] ROLES_SUPERVISION = {"SUPERVISEUR", "EXPLOITANT"};

    @Bean
    SecurityFilterChain chaine(HttpSecurity http, ClientRegistrationRepository clients,
                               GestionnaireConnexion gestionnaire, PlateformeProprietes proprietes) throws Exception {
        http
            .authorizeHttpRequests(a -> a
                .requestMatchers("/", "/aide", "/aide/**", "/css/**", "/img/**", "/error", "/favicon.ico").permitAll()
                .requestMatchers("/actuator/health/**", "/actuator/prometheus").permitAll()
                // Appels entre services : contrôlés par jeton interne dans le contrôleur
                .requestMatchers("/interne/**").permitAll()
                .requestMatchers("/entreprise/**").hasAnyRole(ROLES_ENTREPRISE)
                .requestMatchers("/dgid/**").hasAnyRole(ROLES_DGID)
                .requestMatchers("/supervision/**").hasAnyRole(ROLES_SUPERVISION)
                .anyRequest().authenticated())
            .oauth2Login(o -> o
                .loginPage("/")
                .authorizationEndpoint(e -> e.authorizationRequestResolver(resolveur(clients)))
                .userInfoEndpoint(u -> u.userAuthoritiesMapper(new RolesDepuisJeton()))
                .successHandler(gestionnaire)
                .failureHandler(gestionnaire))
            .logout(l -> l
                .logoutUrl("/deconnexion")
                .logoutSuccessHandler(deconnexionKeycloak(proprietes, gestionnaire)))
            .csrf(c -> c.ignoringRequestMatchers("/interne/**"))
            .headers(h -> h
                .contentSecurityPolicy(csp -> csp.policyDirectives(
                    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'"))
                .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.SAME_ORIGIN)))
            .exceptionHandling(e -> e.accessDeniedPage("/acces-refuse"));
        return http.build();
    }

    /** L'espace entreprise envoie directement vers SENTAX : Keycloak ne montre pas son propre formulaire. */
    static OAuth2AuthorizationRequestResolver resolveur(ClientRegistrationRepository clients) {
        DefaultOAuth2AuthorizationRequestResolver r =
                new DefaultOAuth2AuthorizationRequestResolver(clients, "/oauth2/authorization");
        r.setAuthorizationRequestCustomizer(c -> c.attributes(attrs -> {
            Object id = attrs.get("registration_id");
            if ("entreprise".equals(id)) {
                c.additionalParameters(p -> p.put("kc_idp_hint", "sentax"));
            }
        }));
        return r;
    }

    /** Déconnexion complète : la session Keycloak est fermée aussi, puis retour à la page d'accueil. */
    static LogoutSuccessHandler deconnexionKeycloak(PlateformeProprietes p, GestionnaireConnexion gestionnaire) {
        return (requete, reponse, auth) -> {
            String retour = racine(requete) + "/";
            if (auth != null) {
                gestionnaire.deconnexion(auth, requete);
            }
            if (auth != null && auth.getPrincipal() instanceof OidcUser oidc) {
                String url = UriComponentsBuilder
                        .fromUriString(p.keycloakPublic() + "/realms/facture/protocol/openid-connect/logout")
                        .queryParam("id_token_hint", oidc.getIdToken().getTokenValue())
                        .queryParam("post_logout_redirect_uri", URLEncoder.encode(retour, StandardCharsets.UTF_8))
                        .build(true).toUriString();
                reponse.sendRedirect(url);
            } else {
                reponse.sendRedirect(retour);
            }
        };
    }

    static String racine(HttpServletRequest r) {
        String port = (r.getServerPort() == 80 || r.getServerPort() == 443) ? "" : ":" + r.getServerPort();
        return r.getScheme() + "://" + r.getServerName() + port + r.getContextPath();
    }
}
