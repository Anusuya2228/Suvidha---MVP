import axios from 'axios';

const AUTH_URL = import.meta.env.VITE_AUTH_URL || 'http://localhost:3001';
const UTIL_URL = import.meta.env.VITE_UTIL_URL || 'http://localhost:3002';
const GRIEV_URL = import.meta.env.VITE_GRIEV_URL || 'http://localhost:3003';

function getToken() {
  return sessionStorage.getItem('suvidha_token');
}

const authApi = axios.create({ baseURL: AUTH_URL });
const utilApi = axios.create({ baseURL: UTIL_URL });
const grievApi = axios.create({ baseURL: GRIEV_URL });

// Add auth headers to all requests
[authApi, utilApi, grievApi].forEach(instance => {
  instance.interceptors.request.use(config => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
});

function extractError(err) {
  return err?.response?.data?.error || err?.message || 'Something went wrong. Please try again.';
}

// Auth Service
export async function sendOtp(mobile) {
  try {
    const res = await authApi.post('/auth/send-otp', { mobile });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function verifyOtp(mobile, otp) {
  try {
    const res = await authApi.post('/auth/verify-otp', { mobile, otp });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function verifyToken() {
  try {
    const res = await authApi.get('/auth/verify-token');
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

// Utility Service
export async function fetchBill(type, consumerNo) {
  try {
    const res = await utilApi.get(`/bills/${type}/${consumerNo}`);
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function payBill(type, consumerNo, userId, paymentMethod = 'online') {
  try {
    const res = await utilApi.post(`/bills/${type}/${consumerNo}/pay`, { userId, paymentMethod });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

// Grievance Service
export async function getGrievanceTypes() {
  try {
    const res = await grievApi.get('/grievances/types');
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function submitGrievance(formData) {
  try {
    const res = await grievApi.post('/grievances', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function getGrievance(id) {
  try {
    const res = await grievApi.get(`/grievances/${id}`);
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function getUserGrievances(userId, limit = 5) {
  try {
    const res = await grievApi.get(`/grievances/user/${userId}`, { params: { limit } });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

export async function updateGrievanceStatus(id, status, comment) {
  try {
    const res = await grievApi.patch(`/grievances/${id}/status`, { status, comment });
    return res.data;
  } catch (err) { throw new Error(extractError(err)); }
}

const AI_URL = import.meta.env.VITE_AI_URL || 'http://localhost:3004';
const KYC_URL = import.meta.env.VITE_KYC_URL || 'http://localhost:3005';
const NOTIF_URL = import.meta.env.VITE_NOTIF_URL || 'http://localhost:3006';
const ANALYTICS_URL = import.meta.env.VITE_ANALYTICS_URL || 'http://localhost:3007';
const ADMIN_URL = import.meta.env.VITE_ADMIN_URL || 'http://localhost:3008';

const aiApi = axios.create({ baseURL: AI_URL });
const kycApi = axios.create({ baseURL: KYC_URL });
const notifApi = axios.create({ baseURL: NOTIF_URL });
const analyticsApi = axios.create({ baseURL: ANALYTICS_URL });
const adminApi = axios.create({ baseURL: ADMIN_URL });

[aiApi, kycApi, notifApi, analyticsApi, adminApi].forEach(instance => {
  instance.interceptors.request.use(config => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
});

// Service Catalog
export async function getServices() {
  try { const res = await utilApi.get('/services'); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function submitService(serviceCode, payload) {
  try { const res = await utilApi.post(`/services/${serviceCode}/submit`, payload); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getServiceStatus(serviceCode, refNo) {
  try { const res = await utilApi.get(`/services/${serviceCode}/status/${refNo}`); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// AI Service
export async function sendChatMessage(message, lang, sessionId) {
  try { const res = await aiApi.post('/ai/chat', { message, lang, sessionId }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getAnomalyData(userId, utilityType) {
  try { const res = await aiApi.get(`/ai/anomaly/${userId}/${utilityType}`); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// KYC Service
export async function startKycSession(userId) {
  try { const res = await kycApi.post('/kyc/session', { userId }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function submitLiveness(sessionId, result) {
  try { const res = await kycApi.post('/kyc/liveness', { sessionId, result }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function submitKyc(sessionId, documentType, documentImageBase64) {
  try { const res = await kycApi.post('/kyc/submit', { sessionId, documentType, documentImageBase64 }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getKycStatus(userId) {
  try { const res = await kycApi.get(`/kyc/status/${userId}`); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// Notifications
export async function subscribePush(userId, subscription) {
  try { const res = await notifApi.post('/notifications/subscribe', { userId, subscription }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// Analytics
export async function trackEvent(userId, eventType, serviceCode, metadata) {
  try { const res = await analyticsApi.post('/analytics/event', { userId, eventType, serviceCode, metadata }); return res.data; }
  catch (err) { /* silent fail for analytics */ }
}
export async function getRealtimeMetrics() {
  try { const res = await analyticsApi.get('/analytics/metrics/realtime'); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getSlaMetrics(department) {
  try { const res = await analyticsApi.get('/analytics/metrics/sla', { params: { department } }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// Admin
export async function getAdminGrievances(filters) {
  try { const res = await adminApi.get('/admin/grievances', { params: filters }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function updateAdminGrievance(id, payload) {
  try { const res = await adminApi.patch(`/admin/grievances/${id}`, payload); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getAuditLog(filters) {
  try { const res = await adminApi.get('/admin/audit-log', { params: filters }); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function getStaff() {
  try { const res = await adminApi.get('/admin/staff'); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}

// Auth extensions
export async function refreshToken() {
  try { const res = await authApi.post('/auth/refresh'); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
export async function logout() {
  try { const res = await authApi.post('/auth/logout'); return res.data; }
  catch (err) { throw new Error(extractError(err)); }
}
