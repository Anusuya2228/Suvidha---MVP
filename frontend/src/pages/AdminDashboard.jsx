import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getRealtimeMetrics, getSlaMetrics, getAdminGrievances, updateAdminGrievance, getAuditLog, getStaff } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const TABS = ['Overview', 'Grievances', 'Audit Log'];

function SLABadge({ rate }) {
  const color = rate >= 80 ? 'bg-green-100 text-green-700' : rate >= 60 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700';
  return <span className={`text-xs font-bold px-2 py-1 rounded-full ${color}`}>{rate?.toFixed(1)}%</span>;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState('Overview');
  const [metrics, setMetrics] = useState(null);
  const [sla, setSla] = useState(null);
  const [grievances, setGrievances] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    loadData();
  }, [tab]);

  async function loadData() {
    setLoading(true);
    try {
      if (tab === 'Overview') {
        const [m, s] = await Promise.all([getRealtimeMetrics(), getSlaMetrics()]);
        setMetrics(m?.data);
        setSla(s?.data);
      } else if (tab === 'Grievances') {
        const res = await getAdminGrievances({ status: statusFilter || undefined, limit: 50 });
        setGrievances(res?.data?.grievances || []);
      } else if (tab === 'Audit Log') {
        const res = await getAuditLog({ limit: 50 });
        setAuditLog(res?.data?.entries || []);
      }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }

  async function handleStatusUpdate(id, status) {
    setUpdatingId(id);
    try {
      await updateAdminGrievance(id, { status });
      setGrievances(g => g.map(x => x.id === id ? { ...x, status } : x));
    } catch { /* silent */ }
    finally { setUpdatingId(null); }
  }

  const statusColor = s => s === 'resolved' ? 'bg-green-100 text-green-700' : s === 'in-progress' ? 'bg-blue-100 text-blue-700' : 'bg-yellow-100 text-yellow-700';

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-gray-900 text-white px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center">←</button>
          <h1 className="text-xl font-bold">⚙️ Admin Dashboard</h1>
        </div>
        <span className="text-xs bg-gray-700 px-2 py-1 rounded-full">{user?.mobile}</span>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 bg-white">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-3 text-sm font-semibold transition-colors min-h-[44px] ${tab === t ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
            {t}
          </button>
        ))}
      </div>

      <main className="p-4 max-w-4xl mx-auto">
        {loading ? <div className="flex justify-center py-12"><LoadingSpinner /></div> : (

          <>
            {/* Overview Tab */}
            {tab === 'Overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Daily Active Users', value: metrics?.dau ?? '—', icon: '👥' },
                    { label: 'Transactions (24h)', value: metrics?.totalTransactions24h ?? '—', icon: '📊' },
                  ].map(card => (
                    <div key={card.label} className="bg-white rounded-xl border p-4 text-center">
                      <div className="text-3xl mb-1">{card.icon}</div>
                      <div className="text-2xl font-bold text-gray-900">{card.value}</div>
                      <div className="text-xs text-gray-500 mt-1">{card.label}</div>
                    </div>
                  ))}
                </div>

                {sla?.byDepartment?.length > 0 && (
                  <div className="bg-white rounded-xl border p-4">
                    <h2 className="text-base font-bold text-gray-900 mb-3">SLA Compliance by Department</h2>
                    <div className="space-y-2">
                      {sla.byDepartment.map(d => (
                        <div key={d.department} className="flex items-center justify-between">
                          <span className="text-sm text-gray-700">{d.department}</span>
                          <SLABadge rate={d.slaComplianceRate} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {metrics?.transactionsPerHour?.length > 0 && (
                  <div className="bg-white rounded-xl border p-4">
                    <h2 className="text-base font-bold text-gray-900 mb-3">Transactions per Hour (last 24h)</h2>
                    <div className="flex items-end gap-1 h-20">
                      {metrics.transactionsPerHour.map((h, i) => (
                        <div key={i} className="flex-1 bg-blue-200 rounded-t" style={{ height: `${Math.max(4, (h.count / Math.max(...metrics.transactionsPerHour.map(x => x.count), 1)) * 80)}px` }} title={`${h.hour}:00 — ${h.count}`} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Grievances Tab */}
            {tab === 'Grievances' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  {['', 'submitted', 'in-progress', 'resolved'].map(s => (
                    <button key={s} onClick={() => { setStatusFilter(s); loadData(); }}
                      className={`px-3 py-2 rounded-full text-xs font-semibold min-h-[44px] transition-colors ${statusFilter === s ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>
                      {s || 'All'}
                    </button>
                  ))}
                </div>
                {grievances.length === 0 ? (
                  <p className="text-base text-gray-500 text-center py-8">No grievances found</p>
                ) : grievances.map(g => (
                  <div key={g.id} className="bg-white rounded-xl border p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-gray-900">{g.type}</p>
                        <p className="text-xs text-gray-500">{g.reference_number}</p>
                        {g.department && <p className="text-xs text-blue-600 mt-1">Dept: {g.department}</p>}
                      </div>
                      <span className={`text-xs font-medium px-2 py-1 rounded-full flex-shrink-0 ${statusColor(g.status)}`}>{g.status}</span>
                    </div>
                    <p className="text-sm text-gray-600 line-clamp-2">{g.description}</p>
                    <div className="flex gap-2">
                      {['in-progress', 'resolved'].map(s => (
                        <button key={s} onClick={() => handleStatusUpdate(g.id, s)} disabled={g.status === s || updatingId === g.id}
                          className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg text-xs font-semibold min-h-[44px] hover:bg-gray-50 disabled:opacity-40">
                          {updatingId === g.id ? '...' : `Mark ${s}`}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Audit Log Tab */}
            {tab === 'Audit Log' && (
              <div className="space-y-2">
                {auditLog.length === 0 ? (
                  <p className="text-base text-gray-500 text-center py-8">No audit log entries</p>
                ) : auditLog.map(entry => (
                  <div key={entry.id} className="bg-white rounded-xl border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{entry.action_type}</p>
                        <p className="text-xs text-gray-500">{entry.target_type} #{entry.target_id}</p>
                      </div>
                      <span className="text-xs text-gray-400 flex-shrink-0">{new Date(entry.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">By: {entry.actor_role}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
