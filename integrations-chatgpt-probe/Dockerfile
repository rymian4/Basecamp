FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY fixtures.mjs mcp.mjs http.mjs server.mjs ./
ENV NODE_ENV=production
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
