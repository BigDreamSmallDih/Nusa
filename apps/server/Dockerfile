# Build from the repository root:
#   docker build -f apps/server/Dockerfile -t nusa-server .
FROM node:22-slim AS build
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/server/package.json apps/server/package.json
RUN npm install --workspace @nusa/server --workspace @nusa/shared --include-workspace-root=false
COPY packages/shared packages/shared
COPY apps/server apps/server
RUN npm run db:generate -w @nusa/server && npm run build -w @nusa/server

FROM node:22-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/node_modules node_modules
COPY --from=build /repo/apps/server/dist apps/server/dist
COPY --from=build /repo/apps/server/prisma apps/server/prisma
COPY --from=build /repo/apps/server/package.json apps/server/package.json
WORKDIR /repo/apps/server
EXPOSE 4000
# Apply migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
