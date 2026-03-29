import React, { createContext, useContext, useState } from 'react';
import { getLang, setLang as persistLang } from '../i18n/config';

const LangContext = createContext({ lang: 'en', setLang: () => {} });

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(getLang());

  function setLang(newLang) {
    persistLang(newLang);
    setLangState(newLang);
  }

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
