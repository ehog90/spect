FROM node:16.10.0-alpine3.13

WORKDIR /app

RUN apk add --no-cache --virtual .gyp \
        python3 \
        make \
        g++ \ 
        tzdata
RUN echo "Europe/Budapest" >  /etc/timezone
RUN cp /usr/share/zoneinfo/Europe/Budapest /etc/localtime
RUN apk del tzdata

COPY package.json package-lock.json tsconfig* /app/

RUN npm install

COPY src/ /app/src/

RUN npm run build

CMD node dist/main