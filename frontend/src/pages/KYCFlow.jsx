import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { startKycSession, submitLiveness, submitKyc } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const CHALLENGES = {
  blink_eyes: 'Please blink your eyes',
  turn_head_left: 'Please turn your head to the left',
  turn_head_right: 'Please turn your head to the right',
};

export default function KYCFlow() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [step, setStep] = useState(1); // 1=liveness, 2=document, 3=review
  const [sessionId, setSessionId] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [timer, setTimer] = useState(15);
  const [attempts, setAttempts] = useState(0);
  const [docType, setDocType] = useState('aadhaar');
  const [docImage, setDocImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    startCamera();
    initSession();
    return () => stopCamera();
  }, []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraReady(true);
      }
    } catch {
      setError('Camera access denied. Please allow camera access to complete KYC.');
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop());
  }

  async function initSession() {
    try {
      const res = await startKycSession(user?.userId);
      setSessionId(res.data.sessionId);
      setChallenge(res.data.challenge);
    } catch {
      setError('Failed to start KYC session. Please try again.');
    }
  }

  // Countdown timer for liveness
  useEffect(() => {
    if (step !== 1 || !challenge) return;
    setTimer(15);
    const interval = setInterval(() => {
      setTimer(t => {
        if (t <= 1) {
          clearInterval(interval);
          handleLivenessResult(false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [challenge, step]);

  async function handleLivenessResult(passed) {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await submitLiveness(sessionId, passed ? 'passed' : 'failed');
      if (passed && res.data.passed) {
        setStep(2);
      } else {
        const remaining = res.data.attemptsRemaining ?? 0;
        setAttempts(a => a + 1);
        if (remaining <= 0) {
          setError('Too many failed attempts. Please try again in 10 minutes.');
        } else {
          setError(`Challenge failed. ${remaining} attempt(s) remaining.`);
          // Reset challenge
          await initSession();
        }
      }
    } catch {
      setError('Liveness check failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function captureDocument() {
    if (!videoRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    const base64 = canvas.toDataURL('image/jpeg');
    setDocImage(base64);
    setStep(3);
  }

  async function handleSubmit() {
    if (!docImage || !sessionId) return;
    setLoading(true);
    try {
      const res = await submitKyc(sessionId, docType, docImage);
      setSubmitted(res.data);
      stopCamera();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border p-8 max-w-sm w-full text-center space-y-4">
          <div className="text-5xl">✅</div>
          <h2 className="text-xl font-bold text-gray-900">KYC Submitted</h2>
          <p className="text-base text-gray-600">Your KYC is under review. You'll be notified once approved.</p>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-sm text-gray-500">KYC Reference</p>
            <p className="text-base font-bold mt-1">{submitted.kycReferenceId}</p>
          </div>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700">
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate('/dashboard')} className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center">←</button>
        <h1 className="text-xl font-bold">Identity Verification (KYC)</h1>
      </header>

      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2 py-4 px-4">
        {['Liveness', 'Document', 'Review'].map((s, i) => (
          <React.Fragment key={s}>
            <div className={`flex items-center gap-1 ${step > i + 1 ? 'text-green-600' : step === i + 1 ? 'text-blue-600' : 'text-gray-400'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold border-2 ${step > i + 1 ? 'bg-green-600 border-green-600 text-white' : step === i + 1 ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300'}`}>
                {step > i + 1 ? '✓' : i + 1}
              </div>
              <span className="text-xs font-semibold hidden sm:block">{s}</span>
            </div>
            {i < 2 && <div className={`flex-1 h-1 max-w-[60px] ${step > i + 1 ? 'bg-green-600' : 'bg-gray-200'}`} />}
          </React.Fragment>
        ))}
      </div>

      <main className="p-4 max-w-lg mx-auto space-y-4">
        {error && <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-base" role="alert">{error}</div>}

        {/* Camera preview */}
        <div className="relative bg-black rounded-2xl overflow-hidden" style={{ aspectRatio: '4/3' }}>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {!cameraReady && (
            <div className="absolute inset-0 flex items-center justify-center text-white">
              <LoadingSpinner />
            </div>
          )}
          {step === 2 && (
            <div className="absolute inset-4 border-4 border-yellow-400 rounded-xl opacity-70 pointer-events-none" />
          )}
        </div>

        {/* Step 1: Liveness */}
        {step === 1 && challenge && (
          <div className="bg-white rounded-2xl border p-5 space-y-4 text-center">
            <p className="text-lg font-bold text-gray-900">{CHALLENGES[challenge] || challenge}</p>
            <div className="text-3xl font-bold text-blue-600">{timer}s</div>
            <div className="flex gap-3">
              <button onClick={() => handleLivenessResult(false)} disabled={loading}
                className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl text-base font-semibold min-h-[44px]">
                Failed
              </button>
              <button onClick={() => handleLivenessResult(true)} disabled={loading}
                className="flex-1 bg-green-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-green-700 flex items-center justify-center gap-2">
                {loading ? <LoadingSpinner size="sm" /> : 'Done ✓'}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Document capture */}
        {step === 2 && (
          <div className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Capture Document</h2>
            <div>
              <label className="block text-base font-semibold text-gray-700 mb-2">Document Type</label>
              <select value={docType} onChange={e => setDocType(e.target.value)}
                className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px] bg-white">
                <option value="aadhaar">Aadhaar Card</option>
                <option value="pan">PAN Card</option>
              </select>
            </div>
            <p className="text-sm text-gray-500">Position your {docType === 'aadhaar' ? 'Aadhaar' : 'PAN'} card within the yellow frame and click capture.</p>
            <button onClick={captureDocument}
              className="w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700">
              📸 Capture Document
            </button>
          </div>
        )}

        {/* Step 3: Review */}
        {step === 3 && docImage && (
          <div className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Review & Submit</h2>
            <img src={docImage} alt="Captured document" className="w-full rounded-xl border" />
            <p className="text-sm text-gray-600">Document type: <strong>{docType === 'aadhaar' ? 'Aadhaar Card' : 'PAN Card'}</strong></p>
            <div className="flex gap-3">
              <button onClick={() => { setDocImage(null); setStep(2); }}
                className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl text-base font-semibold min-h-[44px]">
                Retake
              </button>
              <button onClick={handleSubmit} disabled={loading}
                className="flex-1 bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 flex items-center justify-center gap-2">
                {loading ? <LoadingSpinner size="sm" /> : 'Submit KYC'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
