import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { sendOtp, verifyOtp } from '../services/api';
import { t } from '../i18n/config';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Login() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('mobile'); // 'mobile' | 'otp'
  const [mobileError, setMobileError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devOtp, setDevOtp] = useState('');  // DEV: show OTP in UI
  const otpRef = useRef(null);
  const { login } = useAuth();
  const navigate = useNavigate();
  
  // Language from localStorage (matches LangContext pattern)
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('suvidha_lang') || 'en'; } 
    catch { return 'en'; }
  });

  async function handleSendOtp(e) {
    e.preventDefault();
    setMobileError('');
    if (!mobile) { setMobileError('Mobile number is required'); return; }
    if (!/^\d{10}$/.test(mobile)) { setMobileError('Mobile number must be exactly 10 digits'); return; }
    setLoading(true);
    try {
      const res = await sendOtp(mobile);
      if (res?.dev_otp) setDevOtp(res.dev_otp); // DEV: display OTP in UI
      setStep('otp');
      setTimeout(() => otpRef.current?.focus(), 100);
    } catch (err) {
      setMobileError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setOtpError('');
    if (!otp) { setOtpError('OTP is required'); return; }
    setLoading(true);
    try {
      const res = await verifyOtp(mobile, otp);
      login(res.data.token, { userId: res.data.userId, mobile: res.data.mobile });
      navigate('/dashboard');
    } catch (err) {
      setOtpError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function changeLang(newLang) {
    setLang(newLang);
    localStorage.setItem('suvidha_lang', newLang);
  }

  // Translations for Login page using i18n system
  const tr = {
    en: { subtitle: 'Civic services at your fingertips', sendOtp: 'Send OTP', enterOtp: 'Enter OTP', otpPlace: 'Enter 6-digit OTP', verifyOtp: 'Verify OTP', changeNum: '← Change number', otpSent: 'OTP sent to', yourOtp: 'Your OTP:', mobile: 'Mobile Number', mobilePlace: 'Enter 10-digit mobile number' },
    hi: { subtitle: 'नागरिक सेवाएं आपकी उंगलियों पर', sendOtp: 'OTP भेजें', enterOtp: 'OTP दर्ज करें', otpPlace: '6 अंकों का OTP दर्ज करें', verifyOtp: 'OTP सत्यापित करें', changeNum: '← नंबर बदलें', otpSent: 'OTP भेजा गया', yourOtp: 'आपका OTP:', mobile: 'मोबाइल नंबर', mobilePlace: '10 अंकों का मोबाइल नंबर दर्ज करें' },
    ta: { subtitle: 'மக்கள் சேவைகள் உங்கள் விரல் நுனியில்', sendOtp: 'OTP அனுப்பு', enterOtp: 'OTP உள்ளிடுக', otpPlace: '6 இலக்க OTP உள்ளிடுக', verifyOtp: 'OTP சரிபார்க்கவும்', changeNum: '← மாற்று', otpSent: 'OTP அனுப்பப்பட்டது', yourOtp: 'உங்கள் OTP:', mobile: 'மொபைல் எண்', mobilePlace: '10 இலக்க மொபைல் எண்' },
    te: { subtitle: 'पৌ� সেवा আপনার আঙুলের ডগায়', sendOtp: 'OTP পাঠান', enterOtp: 'OTP দিন', otpPlace: '৬ অংকের OTP দিন', verifyOtp: 'OTP যাচাই করুন', changeNum: '← বদলান', otpSent: 'OTP পাঠানো হয়েছে', yourOtp: 'আপনার OTP:', mobile: 'মোবাইল নম্বর', mobilePlace: '১০ অংকের মোবাইল নম্বর দিন' },
    mr: { subtitle: 'नागरिक सेवा आपल्या बोटांवर', sendOtp: 'OTP पाठवा', enterOtp: 'OTP entered', otpPlace: '6 digits OTP', verifyOtp: 'OTP verify करा', changeNum: '← बदला', otpSent: 'OTP पाठवला', yourOtp: 'तुमचा OTP:', mobile: 'मोबाइल नंबर', mobilePlace: '10 अंकांचा मोबाइल नंबर' },
  };
  const label = tr[lang] || tr.en;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
      {/* DEV MODE: OTP banner fixed at top */}
      {devOtp && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-yellow-400 text-yellow-900 text-center py-3 px-4 font-bold text-lg shadow-lg">
          🔑 DEV MODE — OTP: <span className="tracking-widest text-2xl ml-2">{devOtp}</span>
        </div>
      )}
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">🏛️</div>
          <h1 className="text-2xl font-bold text-gray-900">SUVIDHA Lite</h1>
          <p className="text-base text-gray-500 mt-1">{label.subtitle}</p>
          {/* Language selector */}
          <div className="mt-4 flex justify-center gap-1">
            <button type="button" onClick={() => changeLang('en')} className={`text-xs px-2 py-1 rounded-full font-semibold ${lang === 'en' ? 'bg-yellow-400 text-yellow-900' : 'bg-blue-700 text-blue-100'}`}>EN</button>
            <button type="button" onClick={() => changeLang('hi')} className={`text-xs px-2 py-1 rounded-full font-semibold ${lang === 'hi' ? 'bg-yellow-400 text-yellow-900' : 'bg-blue-700 text-blue-100'}`}>हिंदी</button>
            <button type="button" onClick={() => changeLang('ta')} className={`text-xs px-2 py-1 rounded-full font-semibold ${lang === 'ta' ? 'bg-yellow-400 text-yellow-900' : 'bg-blue-700 text-blue-100'}`}>தமிழ்</button>
            <button type="button" onClick={() => changeLang('te')} className={`text-xs px-2 py-1 rounded-full font-semibold ${lang === 'te' ? 'bg-yellow-400 text-yellow-900' : 'bg-blue-700 text-blue-100'}`}>తెలుగు</button>
            <button type="button" onClick={() => changeLang('mr')} className={`text-xs px-2 py-1 rounded-full font-semibold ${lang === 'mr' ? 'bg-yellow-400 text-yellow-900' : 'bg-blue-700 text-blue-100'}`}>मराठी</button>
          </div>
        </div>

        {step === 'mobile' ? (
          <form onSubmit={handleSendOtp} noValidate>
            <label className="block text-base font-semibold text-gray-700 mb-2" htmlFor="mobile">
              {label.mobile}
            </label>
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={mobile}
              onChange={e => setMobile(e.target.value.replace(/\D/g, ''))}
              placeholder={label.mobilePlace}
              className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]"
              aria-describedby={mobileError ? 'mobile-error' : undefined}
            />
            {mobileError && (
              <p id="mobile-error" className="text-red-600 text-sm mt-1" role="alert">
                {mobileError}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-4 w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <LoadingSpinner size="sm" /> : label.sendOtp}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} noValidate>
            <p className="text-sm text-green-600 mb-2 font-medium">{label.otpSent} {mobile}</p>
            {devOtp && (
              <div className="bg-yellow-100 border-2 border-yellow-400 rounded-xl py-4 px-6 mb-4 text-center">
                <p className="text-sm text-yellow-700 mb-1">{label.yourOtp}</p>
                <p className="text-4xl font-bold text-yellow-900 tracking-widest font-mono">{devOtp}</p>
              </div>
            )}
            <label className="block text-base font-semibold text-gray-700 mb-2" htmlFor="otp">
              {label.enterOtp}
            </label>
            <input
              id="otp"
              ref={otpRef}
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder={label.otpPlace}
              className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px] tracking-widest text-center text-xl"
              aria-describedby={otpError ? 'otp-error' : undefined}
            />
            {otpError && (
              <p id="otp-error" className="text-red-600 text-sm mt-1" role="alert">
                {otpError}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-4 w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? <LoadingSpinner size="sm" /> : label.verifyOtp}
            </button>
            <button
              type="button"
              onClick={() => { setStep('mobile'); setOtp(''); setOtpError(''); }}
              className="mt-2 w-full text-blue-600 py-2 text-base min-h-[44px]"
            >
              {label.changeNum}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
