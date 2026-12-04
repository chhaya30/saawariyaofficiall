# Local infrastructure

Start PostgreSQL and Redis from the repository root:

```bash
docker compose -f infra/docker/docker-compose.yml up -d
```

Default local PostgreSQL connection string (development only):

```text
postgresql://postgres:postgres@localhost:5432/saawariya?schema=public
```

Stop services with `docker compose -f infra/docker/docker-compose.yml down`. To preserve local data, do not add `-v`; use `-v` only when you intentionally want to delete the local database/cache volumes. Never use these development credentials in production.
