# Royal Bite Kitchen — all-in-one container (frontend + API in one process).
# Build:  docker build -t royal-bite-kitchen .
# Run:    docker run -p 3000:3000 --env-file .env.production royal-bite-kitchen

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Static frontend + bundled API are served by api/boot.ts on PORT (default 3000).
EXPOSE 3000
CMD ["node", "dist/boot.js"]
