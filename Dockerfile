FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY server ./server
COPY src ./src
COPY public ./public
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5184
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY server ./server
COPY src ./src
COPY --from=build /app/node_modules/postgres ./node_modules/postgres
USER node
EXPOSE 5184
CMD ["node", "server/start.js"]
