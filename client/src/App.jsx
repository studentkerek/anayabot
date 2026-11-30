import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import HomePage from './pages/HomePage';
import TournamentPage from './pages/TournamentPage';
import CreateMatchPage from './pages/CreateMatchPage';
import JoinMatchPage from './pages/JoinMatchPage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import SpectatePage from './pages/SpectatePage';
import ProfilePage from './pages/ProfilePage';
import LeaderboardPage from './pages/LeaderboardPage';
import SettingsPage from './pages/SettingsPage';
import AdminPage from './pages/AdminPage';
import MatchNotFoundPage from './pages/MatchNotFoundPage';

function AppContent() {
  const { user, currentPage, navigate, loading, error, initData, t, needsLanguage, setLanguage } = useApp();

  if (loading) {
    return (
      <div className="app-shell" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '1rem' }}>
        <div style={{ fontSize: '3rem' }}>🎲</div>
        <div className="loading-spinner" />
        <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem' }}>{t('loading')}</p>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="app-shell" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '1rem', padding: '2rem', textAlign: 'center' }}>
        <div style={{ fontSize: '3.5rem' }}>⚠️</div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: '700', color: '#fc8181' }}>{t('connectionError')}</h2>
        <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', maxWidth: '360px', lineHeight: '1.5' }}>
          {initData?.startsWith('browser_guest') ? t('openTelegram') : t('connectionErrorDesc')}
        </p>
        <button className="btn btn-primary" onClick={() => window.location.reload()} style={{ padding: '0.6rem 1.5rem', marginTop: '0.5rem' }}>
          🔄 {t('retryConnection')}
        </button>
        <a className="btn btn-secondary" href={`https://t.me/${(import.meta.env.VITE_BOT_USERNAME || 'LudoSostav_bot').replace(/^@/, '')}`}>📲 {t('openInTelegram')}</a>
      </div>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'home': return <HomePage />;
      case 'tournaments': return <TournamentPage />;
      case 'create-match': return <CreateMatchPage />;
      case 'join-match': return <JoinMatchPage />;
      case 'lobby': return <LobbyPage />;
      case 'game': return <GamePage />;
      case 'spectate': return <SpectatePage />;
      case 'profile': return <ProfilePage />;
      case 'leaderboard': return <LeaderboardPage />;
      case 'settings': return <SettingsPage />;
      case 'admin': return <AdminPage />;
      case 'match-not-found': return <MatchNotFoundPage />;
      default: return <HomePage />;
    }
  };

  const hideNavigation = currentPage === 'game' || currentPage === 'lobby';

  return (
    <div className="app-shell" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {initData?.startsWith('browser_guest') && (
        <div style={{
          background: 'linear-gradient(90deg, #2a6df5 0%, #4a8cff 100%)',
          color: 'white',
          padding: '0.45rem 1rem',
          fontSize: '0.8rem',
          textAlign: 'center',
          fontWeight: '500',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.5rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
        }}>
          <span>🌐 {t('browserPreviewMode')}</span>
          <span style={{ opacity: 0.7 }}>·</span>
          <a href={`https://t.me/${(import.meta.env.VITE_BOT_USERNAME || 'LudoSostav_bot').replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer" style={{ color: '#fff7b2', textDecoration: 'underline', fontWeight: '600' }}>
            {t('openInTelegram')}
          </a>
        </div>
      )}

      <main style={{ flex: 1 }}>{renderPage()}</main>
      {needsLanguage && <div className="language-overlay"><div className="card language-modal"><div style={{fontSize:'2.4rem'}}>🌐</div><h2>{t('chooseLanguage')}</h2>{[['uz','O‘zbekcha'],['ru','Русский'],['qq','Qaraqalpaqsha']].map(([id,label])=><button className="btn btn-primary" key={id} onClick={()=>setLanguage(id)}>{label}</button>)}</div></div>}

      {!hideNavigation && (
        <nav style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: '64px',
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(10px)',
          borderTop: '1px solid rgba(15, 76, 129, 0.12)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          zIndex: 50,
          maxWidth: '480px',
          margin: '0 auto',
          boxShadow: '0 -6px 16px rgba(0,0,0,0.08)'
        }}>
          {[
            { id: 'home', label: t('play'), icon: '🎲' },
            { id: 'spectate', label: t('spectate'), icon: '👁' },
            { id: 'leaderboard', label: t('ranks'), icon: '🏆' },
            { id: 'profile', label: t('profile'), icon: '👤' },
            { id: 'settings', label: t('settings'), icon: '⚙️' }
          ].map(tab => {
            const isActive = currentPage === tab.id;
            return (
              <button key={tab.id} onClick={() => navigate(tab.id)} style={{
                background: 'none',
                border: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                color: isActive ? 'var(--color-accent)' : 'var(--color-muted)',
                cursor: 'pointer',
                padding: '0.35rem',
                fontSize: '0.72rem',
                fontWeight: isActive ? '700' : '600',
                transition: 'color 0.2s'
              }}>
                <span style={{ fontSize: '1.15rem' }}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
