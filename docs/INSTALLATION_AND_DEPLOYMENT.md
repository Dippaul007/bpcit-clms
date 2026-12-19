# BPCIT Central Library Management System — Installation & Deployment Guide

## 1. Prerequisites
- **Node.js 18+** (or Node 20 LTS)
- **Docker Desktop** (for PostgreSQL 16 and Redis 7)

## 2. Local Development Setup
1. Copy the environment template:
   ```bash
   cp .env.example apps/api/.env
   ```
2. Update `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in `apps/api/.env` with strong random strings.
3. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d
   ```
4. Install all workspace dependencies:
   ```bash
   npm install
   ```
5. Build the shared package, run database migrations, and seed BPCIT starter data:
   ```bash
   npm --workspace=packages/shared run build
   npm run db:migrate -- --name init
   npm run db:seed
   ```
6. Start the API and Frontend in separate terminals:
   ```bash
   npm run dev:api   # http://localhost:4000 (Swagger Docs: /api/v1/docs)
   npm run dev:web   # http://localhost:3000
   ```

## 3. Running Automated Tests
```bash
npm run test:api
```

## 4. Production Deployment Notes
- Set `NODE_ENV=production` in `apps/api/.env`.
- Use strong 64-character random secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
- Put PostgreSQL behind a private network/firewall and schedule daily `pg_dump` backups:
  ```bash
  docker exec bpcit-clms-postgres pg_dump -U clms_admin bpcit_clms > backup_$(date +%F).sql
  ```
- Configure `NEXT_PUBLIC_API_URL` on the frontend to point to your HTTPS API domain.
