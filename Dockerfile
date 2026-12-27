FROM node:24-slim
WORKDIR /app
RUN npm install -g pnpm@10.33.0
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build
CMD ["pnpm","exec","tsx","apps/server/src/index.ts"]
