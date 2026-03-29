import React from 'react';
import { useOffline } from '../contexts/OfflineContext';

export default function OfflineBanner() {
  const { isOffline } = useOffline();
  if (!isOffline) return null;
  return (
    <div
      className="bg-yellow-500 text-white text-center py-2 px-4 text-base font-medium"
      role="alert"
      aria-live="polite"
    >
      ⚠️ You are offline. Some features may be limited.
    </div>
  );
}
