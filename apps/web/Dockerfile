FROM node:20-alpine AS base
WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install --workspaces --if-present

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN npm --workspace=packages/shared run build
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm --workspace=apps/web run build

EXPOSE 3000
CMD ["npm", "--workspace=apps/web", "run", "start"]
