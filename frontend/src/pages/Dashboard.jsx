import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useOffline } from '../contexts/OfflineContext';
import { useLang } from '../contexts/LangContext';
import { t } from '../i18n/config';
import { fetchBill, getUserGrievances } from '../services/api';
import BillCard from '../components/BillCard';
import QuickActionCard from '../components/QuickActionCard';
import OfflineBanner from '../components/OfflineBanner';
import LoadingSpinner from '../components/LoadingSpinner';

const BILL_CACHE_KEY = 'suvidha_bills_cache';
const UTILITY_TYPES = ['electricity', 'water', 'gas'];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 18) return 'Good Afternoon';
  return 'Good Evening';
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { isOffline, pendingCount } = useOffline();
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const [bills, setBills] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [loadingBills, setLoadingBills] = useState(true);
  const [loadingGrievances, setLoadingGrievances] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (isOffline) {
        try {
          const cached = JSON.parse(localStorage.getItem(BILL_CACHE_KEY) || '[]');
          setBills(cached);
        } catch { setBills([]); }
        setLoadingBills(false);
        setLoadingGrievances(false);
        return;
      }

      // Fetch bills
      setLoadingBills(true);
      const billResults = [];
      for (const type of UTILITY_TYPES) {
        try {
          const res = await fetchBill(type, user?.userId || 'demo-consumer');
          if (res?.data) billResults.push({ ...res.data, utility: type });
        } catch { /* skip failed */ }
      }
      setBills(billResults);
      try { localStorage.setItem(BILL_CACHE_KEY, JSON.stringify(billResults)); } catch {}
      setLoadingBills(false);

      // Fetch grievances
      setLoadingGrievances(true);
      try {
        const res = await getUserGrievances(user?.userId, 5);
        setGrievances(res?.data?.grievances || []);
      } catch { setGrievances([]); }
      setLoadingGrievances(false);
    }
    loadData();
  }, [isOffline, user]);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OfflineBanner />

      {/* Header */}
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">🏛️ {t('app_name', lang)}</h1>
          <p className="text-sm text-blue-100">{t(`greeting_${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}`, lang)}, Citizen</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Language selector */}
          <select
            value={lang}
            onChange={e => setLang(e.target.value)}
            className="bg-blue-700 text-white text-xs rounded-lg px-2 py-1 border border-blue-500 focus:outline-none min-h-[44px]"
            aria-label="Select language"
          >
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
            <option value="ta">தமிழ்</option>
            <option value="te">తెలుగు</option>
            <option value="mr">मराठी</option>
          </select>
          {pendingCount > 0 && (
            <span className="bg-yellow-400 text-yellow-900 text-xs font-bold px-2 py-1 rounded-full">
              {pendingCount} {t('pending_sync', lang)}
            </span>
          )}
          <button
            onClick={handleLogout}
            className="bg-blue-700 hover:bg-blue-800 text-white px-3 py-2 rounded-lg text-base min-h-[44px] transition-colors"
          >
            {t('nav_logout', lang)}
          </button>
        </div>
      </header>

      <main className="p-4 max-w-lg mx-auto space-y-6">
        {/* Quick Actions */}
        <section>
          <h2 className="text-lg font-bold text-gray-800 mb-3">Quick Actions</h2>
          <div className="grid grid-cols-3 gap-3">
            <QuickActionCard label={t('pay_bills', lang)} icon="💰" to="/bills" />
            <QuickActionCard label={t('file_grievance', lang)} icon="📝" to="/grievance" />
            <QuickActionCard label={t('track_status', lang)} icon="🔍" to="/track" />
            <QuickActionCard label="All Services" icon="🏛️" to="/services" />
            <QuickActionCard label="Verify KYC" icon="🪪" to="/kyc" />
            <QuickActionCard label="Admin" icon="⚙️" to="/admin" />
          </div>
        </section>

        {/* Recent Bills */}
        <section>
          <h2 className="text-lg font-bold text-gray-800 mb-3">{t('recent_bills', lang)}</h2>
          {loadingBills ? (
            <LoadingSpinner />
          ) : bills.length === 0 ? (
            <p className="text-base text-gray-500 bg-white rounded-xl p-4 border">{t('no_bills', lang)}</p>
          ) : (
            <div className="space-y-3">
              {bills.map((bill, i) => (
                <BillCard
                  key={i}
                  utility={bill.utility}
                  amount={bill.amount}
                  dueDate={bill.dueDate}
                  status={bill.status}
                />
              ))}
            </div>
          )}
        </section>

        {/* Recent Grievances */}
        <section>
          <h2 className="text-lg font-bold text-gray-800 mb-3">Recent Grievances</h2>
          {loadingGrievances ? (
            <LoadingSpinner />
          ) : grievances.length === 0 ? (
            <p className="text-base text-gray-500 bg-white rounded-xl p-4 border">No grievances filed yet</p>
          ) : (
            <div className="space-y-3">
              {grievances.map(g => (
                <div
                  key={g.id}
                  className="bg-white rounded-xl border p-4 cursor-pointer hover:bg-gray-50"
                  onClick={() => navigate(`/track?ref=${g.reference_number}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => e.key === 'Enter' && navigate(`/track?ref=${g.reference_number}`)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-base font-semibold text-gray-800">{g.type}</p>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-1">{g.description}</p>
                    </div>
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ml-2 flex-shrink-0 ${
                      g.status === 'resolved' ? 'bg-green-100 text-green-700' :
                      g.status === 'in-progress' ? 'bg-blue-100 text-blue-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {g.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">{g.reference_number}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
