# API, worker and migrations: the same image, another command. Built from backend/.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production STORAGE_PATH=/storage
WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY . .
# A new volume takes over the owner of the folder it is mounted on.
RUN mkdir /storage && chown node /storage
USER node
CMD ["node", "src/server.js"]
