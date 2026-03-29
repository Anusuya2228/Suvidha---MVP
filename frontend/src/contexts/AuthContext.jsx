import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = sessionStorage.getItem('suvidha_user');
      return stored ? JSON.parse(stored) : null;
    } catch { return null; }
  });
  const [token, setToken] = useState(() => sessionStorage.getItem('suvidha_token') || null);

  function login(newToken, newUser) {
    setToken(newToken);
    setUser(newUser);
    sessionStorage.setItem('suvidha_token', newToken);
    sessionStorage.setItem('suvidha_user', JSON.stringify(newUser));
  }

  function logout() {
    setToken(null);
    setUser(null);
    sessionStorage.removeItem('suvidha_token');
    sessionStorage.removeItem('suvidha_user');
  }

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
