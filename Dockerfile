FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && chown node:node /app
COPY --chown=node:node server.js schema.sql catalog.json dev-reload.js staff-routes.js staff-credentials.js vendor-onboarding.js media-routes.js staff.html ./
COPY --chown=node:node scripts/provision-staff.js ./scripts/
COPY --chown=node:node public ./public
USER node
EXPOSE 3000
CMD ["node","server.js"]
