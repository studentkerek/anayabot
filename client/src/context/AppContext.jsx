import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { connectSocket, disconnectSocket, setInitData } from '../socket/socketClient';
import api from '../services/api';
import { translate } from '../i18n/translations';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [socket, setSocket] = useState(null);
  const [currentPage, setCurrentPage] = useState('home');
  const [pageParams, setPageParams] = useState({});
  const [initData, setInitDataState] = useState(null);
  const [needsLanguage, setNeedsLanguage] = useState(false);
  const [language, setLanguageState] = useState(() => {
    try {
      return localStorage.getItem('ludo_language') || 'uz';
    } catch {
      return 'uz';
    }
  });

  const setLanguage = useCallback(async (lang) => {
    setLanguageState(lang);
    setNeedsLanguage(false);
    try {
      localStorage.setItem('ludo_language', lang);
    } catch {}
    try { await api.setLanguage(lang); return true; } catch { return false; }
  }, []);

  const t = useCallback((key, vars = {}) => translate(language, key, vars), [language]);

  const navigate = useCallback((page, params = {}) => {
    setCurrentPage(page);
    setPageParams(params);
    window.scrollTo(0, 0);
  }, []);

  const initTelegram = useCallback(async () => {
    try {
      let tgInitData = '';
      
      if (window.Telegram?.WebApp) {
        const tg = window.Telegram.WebApp;
        try {
          tg.ready();
          tg.expand();
          if (typeof tg.enableClosingConfirmation === 'function') {
            tg.enableClosingConfirmation();
          }
        } catch (e) {
          console.warn('Telegram WebApp ready/expand note:', e.message);
        }
        tgInitData = tg.initData || '';
      }

      if (!tgInitData) {
        let guestId = '';
        try {
          guestId = localStorage.getItem('ludo_guest_id');
          if (!guestId) {
            guestId = 'guest_' + Math.random().toString(36).substring(2, 9);
            localStorage.setItem('ludo_guest_id', guestId);
          }
        } catch (e) {
          guestId = 'guest_' + Math.random().toString(36).substring(2, 9);
        }
        tgInitData = `browser_guest:${guestId}`;
      }

      setInitDataState(tgInitData);
      api.setInitData(tgInitData);
      setInitData(tgInitData);

      const sock = connectSocket(tgInitData);
      setSocket(sock);

      try {
        const data = await api.login();
        setUser(data.user);
        const saved=data.user?.app_language;
        const detected=(data.user?.language_code || '').toLowerCase();
        if (['uz','ru','qq'].includes(saved)) {
          setNeedsLanguage(false);
          setLanguageState(saved); try{localStorage.setItem('ludo_language',saved);}catch{}
        } else {
          let local;try{local=localStorage.getItem('ludo_language');}catch{}
          setLanguageState(['uz','ru','qq'].includes(local)?local:detected.startsWith('ru')?'ru':detected.startsWith('kaa')?'qq':'uz');
          setNeedsLanguage(true);
        }

        const urlParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        
        const rawStartParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param ||
                              urlParams.get('startapp') ||
                              urlParams.get('tgWebAppStartParam') ||
                              hashParams.get('tgWebAppStartParam') ||
                              hashParams.get('startapp') ||
                              urlParams.get('matchId') ||
                              urlParams.get('join') || '';

        let pathParam = '';
        const pathname = window.location.pathname || '';
        if (pathname.startsWith('/match/') || pathname.startsWith('/game/')) {
          pathParam = pathname.split('/')[2] || '';
        }

        const targetPage = urlParams.get('page');

        if (targetPage) {
          setCurrentPage(targetPage);
        } else if (rawStartParam || pathParam) {
          const matchIdentifier = String(rawStartParam || pathParam).replace(/^match_/, '').trim();
          if (matchIdentifier) {
            try {
              let matchData = null;
              try {
                const res = await api.getMatch(matchIdentifier);
                matchData = res?.match;
              } catch (e) {
                const res = await api.findByRoomCode(matchIdentifier.toUpperCase());
                matchData = res?.match;
              }

              if (matchData) {
                const isPlayer = Boolean(
                  data.user?.id &&
                  matchData.players &&
                  matchData.players.some(p => p.userId === data.user.id)
                );

                if (matchData.status === 'playing' || matchData.status === 'completed') {
                  setCurrentPage('game');
                  setPageParams({
                    matchId: matchData.id,
                    spectating: !isPlayer
                  });
                } else if (matchData.status === 'waiting') {
                  setCurrentPage(isPlayer ? 'lobby' : 'join-match');
                  setPageParams(isPlayer ? {matchId:matchData.id} : {roomCode:matchData.room_code});
                } else {
                  setCurrentPage('home');
                }
              } else {
                setCurrentPage('match-not-found');
                setPageParams({ requestedId: matchIdentifier });
              }
            } catch (navErr) {
              console.warn('Auto match routing note:', navErr.message);
              setCurrentPage('match-not-found');
              setPageParams({ requestedId: matchIdentifier });
            }
          }
        }
      } catch (err) {
        console.error('Login failed:', err);
        setError(err.message);
      }
    } catch (err) {
      console.error('Telegram init failed:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initTelegram();
    return () => {
      disconnectSocket();
    };
  }, [initTelegram]);

  return (
    <AppContext.Provider value={{
      user,
      setUser,
      loading,
      error,
      socket,
      currentPage,
      pageParams,
      navigate,
      initData,
      language,
      needsLanguage,
      setLanguage,
      t
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
