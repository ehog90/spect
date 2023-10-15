FROM nginx:1.25.2-alpine3.18 as host

WORKDIR /app
COPY ./nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5003
CMD ["/usr/sbin/nginx", "-g", "daemon off;"]

