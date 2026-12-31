# The web server: serves the built app and passes /api on. Built from frontend/.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY deploy/headers.conf /etc/nginx/headers.conf
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
# Only this one is filled in. Every other $name in the file belongs to nginx.
ENV NGINX_ENVSUBST_FILTER=^DOMAIN$
COPY --from=build /app/dist /usr/share/nginx/html
