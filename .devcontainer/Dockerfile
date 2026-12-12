FROM mcr.microsoft.com/devcontainers/base:noble

COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun

RUN sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
RUN curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
RUN apt update && apt install -y sqlite3 postgresql-client-18
