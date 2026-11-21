# Deployment template; choose and audit an appropriate pinned runtime image before production.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY public ./public
COPY src/core.js ./src/core.js
COPY server ./server
ENV APP_MODE=cloud NODE_ENV=production HOST=0.0.0.0 PORT=8787
USER node
EXPOSE 8787
CMD ["node","server/server.cjs"]
