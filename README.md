# SUVIDHA — Intelligent Citizen Engagement Hub

A full-scale AI-powered civic utility platform with 40+ government services, multilingual support, offline-first PWA, and microservices architecture.

## Quick Start

### 1. Generate VAPID keys (required for push notifications)
```bash
npx web-push generate-vapid-keys
```
Copy the output into `.env`:
```
VAPID_PUBLIC_KEY=<your_public_key>
VAPID_PRIVATE_KEY=<your_private_key>
```

### 2. (Optional) Add API keys in `.env`
- `OPENAI_API_KEY` — for real AI chatbot (uses Ollama locally if blank)
- `MSG91_API_KEY` + `MSG91_TEMPLATE_ID` — for real SMS OTP (shows OTP in response if blank)

### 3. Start everything
```bash
docker-compose up --build
```

### 4. Open the app
- Frontend: http://localhost:3000
- Auth Service: http://localhost:3001
- Utility Service: http://localhost:3002
- Grievance Service: http://localhost:3003
- AI Service: http://localhost:3004
- KYC Service: http://localhost:3005
- Notification Service: http://localhost:3006
- Analytics Service: http://localhost:3007
- Admin Service: http://localhost:3008

## Login (Dev Mode)
1. Enter any 10-digit mobile number
2. Click "Send OTP"
3. The OTP appears in the yellow box on screen (dev mode)
4. Enter it and click "Verify OTP"

## Features
- **40+ Government Services** — Utility bills, social welfare, transport, municipal, commercial
- **AI Chatbot** — RAG-based assistant in English, Hindi, Tamil (uses Ollama locally)
- **Offline-First PWA** — File grievances without internet, auto-syncs when back online
- **Video KYC** — Webcam-based identity verification
- **Admin Dashboard** — Real-time analytics, SLA compliance, grievance management
- **5 Languages** — English, Hindi, Tamil, Telugu, Marathi
- **Push Notifications** — Web Push for grievance status updates
- **QR Code Tracking** — Scan to track any grievance or service request

## Architecture
- 8 Node.js/Express microservices
- PostgreSQL 15 + pgvector
- Redis 7
- React 18 + Tailwind CSS
- Docker Compose
