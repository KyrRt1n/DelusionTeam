FROM node:20-alpine

WORKDIR /app

# Copy root workspace manifests
COPY package*.json ./
COPY backend/package*.json ./backend/
COPY frontend/package*.json ./frontend/

# Install dependencies across workspaces
RUN npm install

# Copy source code and configs
COPY backend ./backend
COPY tsconfig*.json ./

EXPOSE 3000

CMD ["npm", "run", "dev", "--workspace=backend"]
