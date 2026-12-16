"""Réglages lus dans l'environnement, avec des valeurs de développement."""
import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Config:
    port: int = int(os.environ.get("AGENTS_PORT", "8090"))
    donnees: str = os.environ.get("AGENTS_DONNEES", "./donnees")
    jeton_interne: str = os.environ.get("JETON_INTERNE", "jeton-interne-dev")
    portail_url: str = os.environ.get("PORTAIL_URL", "http://localhost:8080")
    keycloak_url: str = os.environ.get("KEYCLOAK_INTERNE", "http://localhost:8081")
    royaume: str = os.environ.get("KEYCLOAK_ROYAUME", "facture")
    client_cyber: str = os.environ.get("AGENT_CYBER_CLIENT", "agent-cyber")
    secret_cyber: str = os.environ.get("AGENT_CYBER_SECRET", "agent-cyber-secret-dev")
    intervalle_cyber: int = int(os.environ.get("AGENT_CYBER_INTERVALLE", "60"))
    astreinte: tuple = field(default_factory=lambda: tuple(
        n.strip() for n in os.environ.get("ASTREINTE_TELEPHONES", "+221770000000").split(",") if n.strip()))
    sms_api_url: str = os.environ.get("SMS_API_URL", "")
    sms_api_jeton: str = os.environ.get("SMS_API_JETON", "")
