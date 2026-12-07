FROM node:22-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
# Di dalam container dashboard harus bind 0.0.0.0; batasi dari host: docker run -p 127.0.0.1:3000:3000
ENV DASHBOARD_HOST=0.0.0.0
EXPOSE 3000
VOLUME ["/app/sessions", "/app/data", "/app/logs", "/app/config"]
CMD ["npm", "start"]
