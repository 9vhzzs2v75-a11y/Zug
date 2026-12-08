FROM node:20-alpine
WORKDIR /app
COPY server.js index.html package.json ./
ENV CLOUD=1
EXPOSE 8080
CMD ["node", "server.js", "--no-browser", "--port", "8080"]
