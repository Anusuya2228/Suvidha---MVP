import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getGrievance } from '../services/api';
import { getEntryByRef } from '../services/offlineStorage';
import Timeline from '../components/Timeline';
import QRCodeDisplay from '../components/QRCodeDisplay';
import LoadingSpinner from '../components/LoadingSpinner';

export default function TrackStatus() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [refNumber, setRefNumber] = useState(searchParams.get('ref') || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-track if ref param is present
  useEffect(() => {
    const ref = searchParams.get('ref');
    if (ref) { setRefNumber(ref); handleTrack(ref); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleTrack(ref) {
    const refToTrack = ref || refNumber;
    if (!refToTrack.trim()) { setError('Please enter a reference number'); return; }
    setError('');
    setResult(null);
    setLoading(true);
    try {
      if (refToTrack.startsWith('OFFLINE_')) {
        const entry = await getEntryByRef(refToTrack);
        if (!entry) { setError('Grievance not found'); return; }
        setResult({ offline: true, entry });
      } else {
        const res = await getGrievance(refToTrack);
        setResult({ online: true, ...res.data });
      }
    } catch (err) {
      if (err.message?.includes('not found') || err.message?.includes('404')) {
        setError('Grievance not found');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    handleTrack();
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate('/dashboard')} className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Back">←</button>
        <h1 className="text-xl font-bold">Track Grievance</h1>
      </header>

      <main className="p-4 max-w-lg mx-auto space-y-6">
        {/* Search */}
        <form onSubmit={handleSubmit} noValidate className="flex gap-2">
          <input
            type="text"
            value={refNumber}
            onChange={e => setRefNumber(e.target.value)}
            placeholder="e.g. GRV-1234567890-ABCD"
            className="flex-1 border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]"
            aria-label="Reference number"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-blue-600 text-white px-5 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center gap-2"
          >
            {loading ? <LoadingSpinner size="sm" /> : 'Track'}
          </button>
        </form>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-base text-red-700" role="alert">
            {error}
          </div>
        )}

        {/* Offline result */}
        {result?.offline && (
          <div className="bg-white rounded-2xl border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Grievance Details</h2>
              <span className={`text-xs font-medium px-3 py-1 rounded-full ${
                result.entry.status === 'synced' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
              }`}>
                {result.entry.status === 'synced' ? '✓ Synced' : '⏳ Pending Sync'}
              </span>
            </div>
            <div className="space-y-2 text-base">
              <div className="flex justify-between"><span className="text-gray-500">Reference</span><span className="font-semibold text-right ml-2 break-all">{result.entry.referenceNumber}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Type</span><span className="font-semibold">{result.entry.type}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Filed</span><span className="font-semibold">{new Date(result.entry.createdAt).toLocaleDateString()}</span></div>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Description</p>
              <p className="text-base text-gray-800">{result.entry.description}</p>
            </div>
          </div>
        )}

        {/* Online result */}
        {result?.online && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">Grievance Details</h2>
                <span className={`text-xs font-medium px-3 py-1 rounded-full ${
                  result.grievance?.status === 'resolved' ? 'bg-green-100 text-green-700' :
                  result.grievance?.status === 'in-progress' ? 'bg-blue-100 text-blue-700' :
                  'bg-yellow-100 text-yellow-700'
                }`}>
                  {result.grievance?.status}
                </span>
              </div>

              <Timeline status={result.grievance?.status || 'submitted'} />

              <div className="space-y-2 text-base">
                <div className="flex justify-between"><span className="text-gray-500">Reference</span><span className="font-semibold text-right ml-2 break-all">{result.grievance?.reference_number}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Type</span><span className="font-semibold">{result.grievance?.type}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Filed</span><span className="font-semibold">{result.grievance?.created_at ? new Date(result.grievance.created_at).toLocaleDateString() : '-'}</span></div>
                {result.grievance?.location && (
                  <div className="flex justify-between"><span className="text-gray-500">Location</span><span className="font-semibold">{result.grievance.location}</span></div>
                )}
                {result.grievance?.resolved_at && (
                  <div className="flex justify-between"><span className="text-gray-500">Resolved</span><span className="font-semibold">{new Date(result.grievance.resolved_at).toLocaleDateString()}</span></div>
                )}
              </div>

              <div>
                <p className="text-sm text-gray-500 mb-1">Description</p>
                <p className="text-base text-gray-800">{result.grievance?.description}</p>
              </div>
            </div>

            {/* Staff Comments — reverse chronological order (Property 21) */}
            {result.comments?.length > 0 && (
              <div className="bg-white rounded-2xl border p-5">
                <h3 className="text-base font-bold text-gray-900 mb-3">Staff Comments</h3>
                <div className="space-y-3">
                  {[...result.comments].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(c => (
                    <div key={c.id} className="border-l-4 border-blue-400 pl-3">
                      <p className="text-base text-gray-800">{c.comment}</p>
                      <p className="text-xs text-gray-400 mt-1">{c.author} · {new Date(c.created_at).toLocaleDateString()}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* QR Code */}
            {result.grievance?.id && (
              <div className="bg-white rounded-2xl border p-5">
                <h3 className="text-base font-bold text-gray-900 mb-3">QR Code</h3>
                <QRCodeDisplay url={`https://suvidha.gov.in/track/${result.grievance.id}`} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
