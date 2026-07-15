# Sử dụng Node.js LTS 20 làm base image
FROM node:20-alpine AS builder

WORKDIR /app

# Sao chép package files
COPY package*.json ./

# Cài đặt dependencies (bao gồm devDependencies để biên dịch TS)
RUN npm install

# Sao chép schema prisma và sinh client
COPY prisma ./prisma
RUN npx prisma generate

# Sao chép toàn bộ source code backend
COPY . .

# Biên dịch TypeScript sang JavaScript
RUN npm run build

# --- Stage 2: Môi trường runtime rút gọn ---
FROM node:20-alpine

# Cài đặt thêm OpenSSL 1.1 compat, libc6-compat cho Alpine để Prisma không bị crash libssl.so.1.1
RUN apk add --no-cache openssl openssl-dev libc6-compat

WORKDIR /app

COPY package*.json ./

# Chỉ cài đặt dependencies production
RUN npm install --production

# Sao chép Prisma schema và node_modules từ builder đã có client được gen
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/config ./config
COPY --from=builder /app/routes ./routes
COPY --from=builder /app/eng.traineddata ./
COPY --from=builder /app/vie.traineddata ./

# Expose cổng chạy ứng dụng (mặc định là 3000)
EXPOSE 3000

# Khởi chạy server biên dịch
CMD ["node", "dist/server.js"]
