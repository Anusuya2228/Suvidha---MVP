import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getPendingCount } from '../services/offlineStorage';

const OfflineContext = createContext({ isOffline: false, pendingCount: 0, refreshPendingCount: () => {} });

export function OfflineProvider({ children }) {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPendingCount = useCallback(async () => {
    try {
      const count = await getPendingCount();
      setPendingCount(count);
    } catch { setPendingCount(0); }
  }, []);

  useEffect(() => {
    refreshPendingCount();

    function handleOnline() {
      setIsOffline(false);
      refreshPendingCount();
    }
    function handleOffline() {
      setIsOffline(true);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshPendingCount]);

  return (
    <OfflineContext.Provider value={{ isOffline, pendingCount, refreshPendingCount }}>
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  return useContext(OfflineContext);
}
