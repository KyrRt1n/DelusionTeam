FROM node:20-alpine

WORKDIR /app

# Copy root workspace manifests
COPY package*.json ./
COPY frontend/package*.json ./frontend/
COPY backend/package*.json ./backend/

# Install dependencies across workspaces
RUN npm install

# Copy source code and configs
COPY frontend ./frontend

EXPOSE 5173

CMD ["npm", "run", "dev", "--workspace=frontend", "--", "--host", "0.0.0.0"]
