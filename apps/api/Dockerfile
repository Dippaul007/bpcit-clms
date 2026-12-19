FROM node:20-alpine AS base
WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspaces --if-present

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm --workspace=packages/shared run build
RUN npm --workspace=apps/api run db:generate
RUN npm --workspace=apps/api run build

EXPOSE 4000
CMD ["npm", "--workspace=apps/api", "run", "start"]
