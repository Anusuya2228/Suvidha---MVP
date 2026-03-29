import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useOffline } from '../contexts/OfflineContext';
import { getGrievanceTypes, submitGrievance } from '../services/api';
import { addToQueue } from '../services/offlineStorage';
import LoadingSpinner from '../components/LoadingSpinner';
import QRCodeDisplay from '../components/QRCodeDisplay';

export default function GrievanceForm() {
  const { user } = useAuth();
  const { isOffline, refreshPendingCount } = useOffline();
  const navigate = useNavigate();

  const [types, setTypes] = useState([]);
  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [typeError, setTypeError] = useState('');
  const [descError, setDescError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  // submitted: { referenceNumber, qrCodeUrl } | { referenceNumber, offline: true } | null
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    getGrievanceTypes()
      .then(res => setTypes(res?.data?.types || []))
      .catch(() =>
        setTypes([
          'Street Light Issue',
          'Road Damage',
          'Water Supply Problem',
          'Garbage Collection',
          'Other',
        ])
      );
  }, []);

  function handlePhotoChange(e) {
    setPhotoError('');
    const file = e.target.files?.[0];
    if (!file) { setPhoto(null); return; }
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setPhotoError('Photo must be JPEG, JPG, PNG, or GIF');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Photo must not exceed 5 MB');
      e.target.value = '';
      return;
    }
    setPhoto(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setTypeError('');
    setDescError('');
    setSubmitError('');

    let valid = true;
    if (!type) { setTypeError('Please select an issue type'); valid = false; }
    if (!description.trim()) { setDescError('Description is required'); valid = false; }
    if (!valid) return;

    setLoading(true);
    try {
      if (isOffline) {
        let photoBase64 = null;
        if (photo) {
          photoBase64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(photo);
          });
        }
        const referenceNumber = `OFFLINE_${Date.now()}_${Math.random()
          .toString(36)
          .substr(2, 4)
          .toUpperCase()}`;
        await addToQueue({
          referenceNumber,
          type,
          description,
          location: location || null,
          photoBase64,
          userId: user?.userId,
        });
        await refreshPendingCount();
        setSubmitted({ referenceNumber, offline: true });
      } else {
        const formData = new FormData();
        formData.append('userId', user?.userId || '');
        formData.append('type', type);
        formData.append('description', description);
        if (location) formData.append('location', location);
        if (photo) formData.append('photo', photo);
        const res = await submitGrievance(formData);
        setSubmitted({
          referenceNumber: res.data.referenceNumber,
          qrCodeUrl: res.data.qrCodeUrl,
        });
      }
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-blue-600 text-white px-4 py-4">
          <h1 className="text-xl font-bold">Grievance Submitted</h1>
        </header>
        <main className="p-4 max-w-lg mx-auto space-y-4">
          <div className="bg-white rounded-2xl border p-6 text-center space-y-4">
            <div className="text-5xl">{submitted.offline ? '📥' : '✅'}</div>
            <h2 className="text-xl font-bold text-gray-900">
              {submitted.offline ? 'Saved Locally' : 'Grievance Submitted'}
            </h2>
            {submitted.offline ? (
              <p className="text-base text-yellow-700 bg-yellow-50 rounded-xl p-3">
                ⚠️ You are offline. Your grievance has been saved and will sync automatically when
                you're back online.
              </p>
            ) : (
              <p className="text-base text-green-700 bg-green-50 rounded-xl p-3">
                Your grievance has been submitted successfully.
              </p>
            )}
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-sm text-gray-500">Reference Number</p>
              <p className="text-base font-bold text-gray-900 mt-1 break-all">
                {submitted.referenceNumber}
              </p>
            </div>
            {submitted.qrCodeUrl && (
              <div>
                <p className="text-sm text-gray-500 mb-2">Scan to track your grievance</p>
                <QRCodeDisplay url={submitted.qrCodeUrl} />
              </div>
            )}
          </div>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors"
          >
            Back to Dashboard
          </button>
          <button
            onClick={() => navigate(`/track?ref=${submitted.referenceNumber}`)}
            className="w-full border-2 border-blue-600 text-blue-600 py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-50 transition-colors"
          >
            Track This Grievance
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button
          onClick={() => navigate('/dashboard')}
          className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Back"
        >
          ←
        </button>
        <h1 className="text-xl font-bold">File a Grievance</h1>
      </header>

      <main className="p-4 max-w-lg mx-auto">
        {isOffline && (
          <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-3 mb-4 text-sm text-yellow-800">
            ⚠️ You are offline. Your grievance will be saved locally and synced when online.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Issue Type */}
          <div>
            <label
              className="block text-base font-semibold text-gray-700 mb-2"
              htmlFor="issue-type"
            >
              Issue Type *
            </label>
            <select
              id="issue-type"
              value={type}
              onChange={e => setType(e.target.value)}
              className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px] bg-white"
              aria-describedby={typeError ? 'type-error' : undefined}
            >
              <option value="">Select issue type</option>
              {types.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {typeError && (
              <p id="type-error" className="text-red-600 text-sm mt-1" role="alert">
                {typeError}
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <label
              className="block text-base font-semibold text-gray-700 mb-2"
              htmlFor="description"
            >
              Description *
            </label>
            <textarea
              id="description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the issue in detail"
              rows={4}
              className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 resize-none"
              aria-describedby={descError ? 'desc-error' : undefined}
            />
            {descError && (
              <p id="desc-error" className="text-red-600 text-sm mt-1" role="alert">
                {descError}
              </p>
            )}
          </div>

          {/* Location */}
          <div>
            <label
              className="block text-base font-semibold text-gray-700 mb-2"
              htmlFor="location"
            >
              Location (optional)
            </label>
            <input
              id="location"
              type="text"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Enter location"
              className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]"
            />
          </div>

          {/* Photo */}
          <div>
            <label
              className="block text-base font-semibold text-gray-700 mb-2"
              htmlFor="photo"
            >
              Attach Photo (optional)
            </label>
            <input
              id="photo"
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/gif"
              onChange={handlePhotoChange}
              className="w-full text-base text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-base file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 min-h-[44px]"
            />
            {photoError && (
              <p className="text-red-600 text-sm mt-1" role="alert">
                {photoError}
              </p>
            )}
          </div>

          {submitError && (
            <p className="text-red-600 text-sm" role="alert">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? (
              <LoadingSpinner size="sm" />
            ) : isOffline ? (
              'Save Offline'
            ) : (
              'Submit Grievance'
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
