FROM node:22-alpine
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.33.4 --activate

COPY package.json ./
RUN pnpm install --ignore-workspace

COPY . .

# O Compose publica a API em localhost:3000 no host. O valor é embutido no build.
ENV NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
ENV NEXT_PUBLIC_API_MOCK=false

RUN pnpm build

EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
