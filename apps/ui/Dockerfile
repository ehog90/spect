FROM nginx:1.27.0-alpine3.19 as host

WORKDIR /app
COPY ./nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5003
CMD ["/usr/sbin/nginx", "-g", "daemon off;"]

