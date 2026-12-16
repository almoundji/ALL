package sn.facture.portail;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Portail de la plateforme de facture électronique. Prototype non officiel. */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class PortailApplication {
    public static void main(String[] args) {
        SpringApplication.run(PortailApplication.class, args);
    }
}
