import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchBill, payBill } from '../services/api';
import BillCard from '../components/BillCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ReceiptModal from '../components/ReceiptModal';

const UTILITIES = [
  { type: 'electricity', label: 'Electricity', icon: '⚡', color: 'border-yellow-400 bg-yellow-50' },
  { type: 'water', label: 'Water', icon: '💧', color: 'border-blue-400 bg-blue-50' },
  { type: 'gas', label: 'Gas', icon: '🔥', color: 'border-orange-400 bg-orange-50' },
];

export default function BillPayment() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedType, setSelectedType] = useState(null);
  const [consumerNo, setConsumerNo] = useState('');
  const [consumerError, setConsumerError] = useState('');
  const [bill, setBill] = useState(null);
  const [fetchError, setFetchError] = useState('');
  const [payError, setPayError] = useState('');
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [loadingPay, setLoadingPay] = useState(false);
  const [receipt, setReceipt] = useState(null);

  async function handleFetchBill(e) {
    e.preventDefault();
    setConsumerError('');
    setFetchError('');
    if (!consumerNo.trim()) { setConsumerError('Consumer number is required'); return; }
    setLoadingFetch(true);
    try {
      const res = await fetchBill(selectedType, consumerNo.trim());
      setBill(res.data);
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setLoadingFetch(false);
    }
  }

  async function handlePayBill() {
    setPayError('');
    setLoadingPay(true);
    try {
      const res = await payBill(selectedType, consumerNo.trim(), user?.userId);
      setReceipt(res.data.receipt);
      setTimeout(() => navigate('/dashboard'), 3000);
    } catch (err) {
      setPayError(err.message);
    } finally {
      setLoadingPay(false);
    }
  }

  function reset() {
    setSelectedType(null);
    setConsumerNo('');
    setBill(null);
    setConsumerError('');
    setFetchError('');
    setPayError('');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {receipt && <ReceiptModal receipt={receipt} onClose={() => navigate('/dashboard')} />}

      {/* Header */}
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button
          onClick={() => navigate('/dashboard')}
          className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Back to dashboard"
        >
          ←
        </button>
        <h1 className="text-xl font-bold">Pay Bills</h1>
      </header>

      <main className="p-4 max-w-lg mx-auto space-y-6">
        {/* Step 1: Select utility */}
        <section>
          <h2 className="text-lg font-bold text-gray-800 mb-3">Select Utility</h2>
          <div className="grid grid-cols-3 gap-3">
            {UTILITIES.map(u => (
              <button
                key={u.type}
                onClick={() => { setSelectedType(u.type); setBill(null); setConsumerNo(''); setFetchError(''); }}
                className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 min-h-[88px] transition-all ${
                  selectedType === u.type
                    ? u.color + ' border-opacity-100 shadow-md'
                    : 'bg-white border-gray-200 hover:border-gray-300'
                }`}
                aria-pressed={selectedType === u.type}
              >
                <span className="text-3xl mb-1" aria-hidden="true">{u.icon}</span>
                <span className="text-base font-semibold text-gray-800">{u.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: Consumer number */}
        {selectedType && !bill && (
          <section>
            <h2 className="text-lg font-bold text-gray-800 mb-3">Enter Consumer Number</h2>
            <form onSubmit={handleFetchBill} noValidate>
              <input
                type="text"
                value={consumerNo}
                onChange={e => setConsumerNo(e.target.value)}
                placeholder="Enter consumer number"
                aria-label="Consumer number"
                aria-describedby={consumerError ? 'consumer-error' : undefined}
                className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]"
              />
              {consumerError && (
                <p id="consumer-error" className="text-red-600 text-sm mt-1" role="alert">
                  {consumerError}
                </p>
              )}
              {fetchError && (
                <p className="text-red-600 text-sm mt-1" role="alert">{fetchError}</p>
              )}
              <button
                type="submit"
                disabled={loadingFetch}
                className="mt-3 w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loadingFetch ? <LoadingSpinner size="sm" /> : 'Fetch Bill'}
              </button>
            </form>
          </section>
        )}

        {/* Step 3: Bill details + Pay */}
        {bill && (
          <section>
            <h2 className="text-lg font-bold text-gray-800 mb-3">Bill Details</h2>
            <BillCard
              utility={selectedType}
              amount={bill.amount}
              dueDate={bill.dueDate}
              status={bill.status}
            />
            <div className="mt-3 bg-white rounded-xl border p-4 space-y-2 text-base">
              <div className="flex justify-between">
                <span className="text-gray-500">Provider</span>
                <span className="font-semibold">{bill.providerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Bill Month</span>
                <span className="font-semibold">{bill.billMonth}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Consumer No.</span>
                <span className="font-semibold">{bill.consumerNumber}</span>
              </div>
            </div>
            {payError && (
              <p className="text-red-600 text-sm mt-2" role="alert">{payError}</p>
            )}
            <div className="flex gap-3 mt-4">
              <button
                onClick={reset}
                className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-gray-50"
              >
                Back
              </button>
              <button
                onClick={handlePayBill}
                disabled={loadingPay}
                className="flex-grow bg-green-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-green-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loadingPay ? <LoadingSpinner size="sm" /> : `Pay ₹${bill.amount}`}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
