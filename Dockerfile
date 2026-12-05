FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
VOLUME ["/app/sessions", "/app/data", "/app/logs", "/app/config"]
CMD ["npm", "start"]
