FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=7000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
EXPOSE 7000
CMD ["npm", "start"]
