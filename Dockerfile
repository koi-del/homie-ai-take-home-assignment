FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV HOMIE_DB_PATH=/app/.data/homie.sqlite

RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]
