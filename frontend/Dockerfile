# Build stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# Accept build-time env vars for Vite
ARG VITE_AUTH_URL=http://localhost:3001
ARG VITE_UTIL_URL=http://localhost:3002
ARG VITE_GRIEV_URL=http://localhost:3003
ARG VITE_AI_URL=http://localhost:3004
ARG VITE_KYC_URL=http://localhost:3005
ARG VITE_NOTIF_URL=http://localhost:3006
ARG VITE_ANALYTICS_URL=http://localhost:3007
ARG VITE_ADMIN_URL=http://localhost:3008
ARG VITE_VAPID_PUBLIC_KEY=

ENV VITE_AUTH_URL=$VITE_AUTH_URL
ENV VITE_UTIL_URL=$VITE_UTIL_URL
ENV VITE_GRIEV_URL=$VITE_GRIEV_URL
ENV VITE_AI_URL=$VITE_AI_URL
ENV VITE_KYC_URL=$VITE_KYC_URL
ENV VITE_NOTIF_URL=$VITE_NOTIF_URL
ENV VITE_ANALYTICS_URL=$VITE_ANALYTICS_URL
ENV VITE_ADMIN_URL=$VITE_ADMIN_URL
ENV VITE_VAPID_PUBLIC_KEY=$VITE_VAPID_PUBLIC_KEY

RUN npm run build

# Serve stage
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
