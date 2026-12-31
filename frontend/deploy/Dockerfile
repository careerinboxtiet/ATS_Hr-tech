# The web server: serves the built app and passes /api on. Built from frontend/.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Like /ats/ when the app is one of several on a website.
ARG BASE_PATH=/
COPY . .
RUN BASE_PATH=$BASE_PATH npm run build

FROM nginx:stable-alpine
# nginx.conf for a server of its own, hub.conf behind another nginx.
ARG FRONT=nginx.conf
COPY deploy/headers.conf deploy/app.conf /etc/nginx/
COPY deploy/log.conf /etc/nginx/conf.d/00-log.conf
COPY deploy/${FRONT} /etc/nginx/templates/default.conf.template
# Only this one is filled in. Every other $name in the file belongs to nginx.
ENV NGINX_ENVSUBST_FILTER=^DOMAIN$
COPY --from=build /app/dist /usr/share/nginx/html
