FROM python:3.13-slim
RUN useradd --system --uid 10002 agents && mkdir -p /donnees && chown agents /donnees
WORKDIR /app
COPY agents /app/agents
USER 10002
ENV AGENTS_DONNEES=/donnees PYTHONUNBUFFERED=1
EXPOSE 8090
CMD ["python", "-m", "agents"]
