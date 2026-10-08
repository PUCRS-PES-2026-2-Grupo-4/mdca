FROM node:24-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY services/frontend/package.json ./services/frontend/package.json

RUN npm ci --workspace=mdca-front --include-workspace-root=false --ignore-scripts

COPY services/frontend ./services/frontend

RUN npm run build --workspace=mdca-front

WORKDIR /app/services/frontend
EXPOSE 3000
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "3000"]
