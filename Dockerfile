# Lead Engine: one image, used by the web page, the email worker and the ads worker.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
# Which version is running (shown on the admin dashboard). Set by scripts/vps-setup.sh from git.
ARG VERSION=unknown
ENV APP_VERSION=$VERSION
USER node
EXPOSE 3000
CMD ["node", "src/app.js"]
