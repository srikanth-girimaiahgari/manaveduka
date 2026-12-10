FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && chown node:node /app
COPY --chown=node:node server.js schema.sql catalog.json dev-reload.js ./
COPY --chown=node:node public ./public
USER node
EXPOSE 3000
CMD ["node","server.js"]