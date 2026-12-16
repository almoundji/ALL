package sn.facture.portail.supervision;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** Clients HTTP courts : un composant de supervision lent ne doit pas bloquer l'écran. */
final class ClientsHttp {

    private ClientsHttp() {
    }

    static RestClient vers(String base) {
        HttpClient http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .proxy(HttpClient.Builder.NO_PROXY)
                .build();
        JdkClientHttpRequestFactory fabrique = new JdkClientHttpRequestFactory(http);
        fabrique.setReadTimeout(Duration.ofSeconds(3));
        return RestClient.builder().baseUrl(base).requestFactory(fabrique).build();
    }
}
