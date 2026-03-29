import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { OfflineProvider } from './contexts/OfflineContext';
import { LangProvider } from './contexts/LangContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import BillPayment from './pages/BillPayment';
import GrievanceForm from './pages/GrievanceForm';
import TrackStatus from './pages/TrackStatus';
import ServiceCatalog from './pages/ServiceCatalog';
import ServiceRequest from './pages/ServiceRequest';
import AdminDashboard from './pages/AdminDashboard';
import KYCFlow from './pages/KYCFlow';
import ChatWidget from './components/ChatWidget';

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}<ChatWidget /></> : <Navigate to="/login" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/bills" element={<ProtectedRoute><BillPayment /></ProtectedRoute>} />
      <Route path="/grievance" element={<ProtectedRoute><GrievanceForm /></ProtectedRoute>} />
      <Route path="/track" element={<ProtectedRoute><TrackStatus /></ProtectedRoute>} />
      <Route path="/services" element={<ProtectedRoute><ServiceCatalog /></ProtectedRoute>} />
      <Route path="/services/:serviceCode" element={<ProtectedRoute><ServiceRequest /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
      <Route path="/kyc" element={<ProtectedRoute><KYCFlow /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LangProvider>
        <AuthProvider>
          <OfflineProvider>
            <AppRoutes />
          </OfflineProvider>
        </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
