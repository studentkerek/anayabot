FROM node:24-bookworm-slim

WORKDIR /app

COPY . .

ARG VITE_SERVER_URL
ENV VITE_SERVER_URL=$VITE_SERVER_URL

RUN npm install --prefix server --omit=dev
RUN npm install --prefix client --include=dev
RUN npm run build --prefix client
RUN test -f client/dist/index.html

ENV NODE_ENV=production

EXPOSE 3001

CMD ["node", "server/src/index.js"]
