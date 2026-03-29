import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getServices, submitService } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useOffline } from '../contexts/OfflineContext';
import { addToQueue } from '../services/offlineStorage';
import LoadingSpinner from '../components/LoadingSpinner';
import QRCodeDisplay from '../components/QRCodeDisplay';

export default function ServiceRequest() {
  const { serviceCode } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOffline, refreshPendingCount } = useOffline();
  const [connector, setConnector] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    getServices().then(res => {
      const allServices = Object.values(res?.data?.categories || {}).flat();
      const found = allServices.find(s => s.serviceCode === serviceCode || s.key === serviceCode);
      setConnector(found || null);
    }).catch(() => {});
  }, [serviceCode]);

  function validate() {
    const errs = {};
    connector?.fields?.forEach(f => {
      if (f.required && !form[f.name]) errs[f.name] = `${f.label} is required`;
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      if (isOffline) {
        const refNo = `SVC-${serviceCode}-OFFLINE-${Date.now()}`;
        await addToQueue({ referenceNumber: refNo, serviceCode, payload: { ...form, userId: user?.userId }, userId: user?.userId });
        await refreshPendingCount();
        setSubmitted({ referenceNumber: refNo, offline: true });
      } else {
        const res = await submitService(serviceCode, { ...form, userId: user?.userId });
        setSubmitted({ referenceNumber: res.data.referenceNumber, slaDeadline: res.data.slaDeadline, receipt: res.data.receipt });
      }
    } catch (err) {
      setErrors({ _submit: err.message });
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-blue-600 text-white px-4 py-4"><h1 className="text-xl font-bold">Request Submitted</h1></header>
        <main className="p-4 max-w-lg mx-auto space-y-4">
          <div className="bg-white rounded-2xl border p-6 text-center space-y-4">
            <div className="text-5xl">{submitted.offline ? '📥' : '✅'}</div>
            <h2 className="text-xl font-bold">{submitted.offline ? 'Saved Locally' : 'Request Submitted'}</h2>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-sm text-gray-500">Reference Number</p>
              <p className="text-base font-bold break-all mt-1">{submitted.referenceNumber}</p>
            </div>
            {submitted.slaDeadline && (
              <p className="text-sm text-gray-500">Expected by: {new Date(submitted.slaDeadline).toLocaleDateString()}</p>
            )}
            {!submitted.offline && <QRCodeDisplay url={`https://suvidha.gov.in/track/${submitted.referenceNumber}`} />}
          </div>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700">Back to Dashboard</button>
        </main>
      </div>
    );
  }

  if (!connector) return <div className="p-8 text-center"><LoadingSpinner /></div>;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate('/services')} className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center">←</button>
        <h1 className="text-xl font-bold">{connector.icon} {connector.name}</h1>
      </header>
      <main className="p-4 max-w-lg mx-auto">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {connector.fields?.map(field => (
            <div key={field.name}>
              <label className="block text-base font-semibold text-gray-700 mb-2" htmlFor={field.name}>
                {field.label}{field.required && ' *'}
              </label>
              {field.type === 'select' ? (
                <select id={field.name} value={form[field.name] || ''} onChange={e => setForm(f => ({ ...f, [field.name]: e.target.value }))}
                  className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px] bg-white">
                  <option value="">Select {field.label}</option>
                  {field.options?.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea id={field.name} value={form[field.name] || ''} onChange={e => setForm(f => ({ ...f, [field.name]: e.target.value }))}
                  rows={3} className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 resize-none" />
              ) : (
                <input id={field.name} type={field.type || 'text'} value={form[field.name] || ''} onChange={e => setForm(f => ({ ...f, [field.name]: e.target.value }))}
                  className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]" />
              )}
              {errors[field.name] && <p className="text-red-600 text-sm mt-1" role="alert">{errors[field.name]}</p>}
            </div>
          ))}
          {errors._submit && <p className="text-red-600 text-sm" role="alert">{errors._submit}</p>}
          <button type="submit" disabled={loading}
            className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2">
            {loading ? <LoadingSpinner size="sm" /> : (isOffline ? 'Save Offline' : 'Submit Request')}
          </button>
        </form>
      </main>
    </div>
  );
}
