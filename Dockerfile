FROM node:22-alpine
ARG VCS_REF=local
LABEL org.opencontainers.image.source="https://github.com/srikanth-girimaiahgari/manaveduka" \
      org.opencontainers.image.revision="${VCS_REF}"
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && chown node:node /app
COPY --chown=node:node server ./server
COPY --chown=node:node db ./db
COPY --chown=node:node data ./data
COPY --chown=node:node scripts/provision-staff.js ./scripts/
COPY --chown=node:node public ./public
USER node
EXPOSE 3000
CMD ["node","server/server.js"]
