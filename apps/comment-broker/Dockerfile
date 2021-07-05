FROM node:16.3.0-alpine3.13

WORKDIR /app

COPY package.json package-lock.json tsconfig* /app/

RUN npm install

COPY src/ /app/src/

RUN npm run build

CMD node dist/main