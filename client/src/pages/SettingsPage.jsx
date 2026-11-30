import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {preference,savePreference} from '../game/preferences';

function SettingsPage() {
  const { navigate, user, language, setLanguage, t } = useApp();
  const [soundEnabled, setSoundEnabled] = useState(()=>preference('sound'));
  const [vibrationEnabled, setVibrationEnabled] = useState(()=>preference('vibration'));
  const [chatPreview, setChatPreview] = useState(()=>preference('chatPreview',false));

  const languageOptions = [
    { id: 'uz', label: 'O‘zbekcha' },
    { id: 'ru', label: 'Русский' },
    { id: 'qq', label: 'Qaraqalpaqsha' }
  ];

  return (
    <div className="page" style={{ paddingTop: '1rem', paddingBottom: '5rem' }}>
      <div className="page-header">
        <button onClick={() => navigate('home')} style={{ background: 'none', border: 'none', color: 'var(--color-muted)', cursor: 'pointer', fontSize: '1.2rem' }}>←</button>
        <h1 style={{ fontSize: '1.2rem', fontWeight: '700' }}>{t('settingsRules')}</h1>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2 style={{ fontSize: '0.95rem', fontWeight: '700', marginBottom: '0.75rem' }}>{t('language')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.5rem' }}>
          {languageOptions.map(option => (
            <button key={option.id} onClick={async () => {const ok=await setLanguage(option.id); if(!ok) alert(t('settingsSaveFailed'));}} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 0.9rem', borderRadius: '0.75rem',
              border: language === option.id ? '2px solid var(--color-accent)' : '1px solid rgba(0,0,0,0.08)',
              background: language === option.id ? 'rgba(42,109,245,0.10)' : '#f8fbff', cursor: 'pointer', color: 'var(--color-text)', fontWeight: '600'
            }}>
              <span>{option.label}</span>
              <span>{language === option.id ? '✅' : '🌐'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '0.95rem', fontWeight: '700', marginBottom: '1rem' }}>{t('gamePreferences')}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SettingToggle title={t('soundEffects')} desc={t('soundEffectsDesc')} checked={soundEnabled} onChange={v=>{setSoundEnabled(v);savePreference('sound',v)}} />
          <SettingToggle title={t('hapticFeedback')} desc={t('hapticFeedbackDesc')} checked={vibrationEnabled} onChange={v=>{setVibrationEnabled(v);savePreference('vibration',v)}} />
          <SettingToggle title={t('inGameChatOverlay')} desc={t('inGameChatOverlayDesc')} checked={chatPreview} onChange={v=>{setChatPreview(v);savePreference('chatPreview',v)}} />
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '0.95rem', fontWeight: '700', marginBottom: '0.75rem' }}>🎲 {t('officialRules')}</h2>
        <div style={{ fontSize: '0.825rem', color: 'var(--color-muted)', display: 'flex', flexDirection: 'column', gap: '0.5rem', lineHeight: '1.5' }}>
          <div>1. {t('rule1')}</div>
          <div>2. {t('rule2')}</div>
          <div>3. {t('rule3')}</div>
          <div>4. {t('rule4')}</div>
          <div>5. {t('rule5')}</div>
        </div>
      </div>

      {user?.is_admin && (
        <button className="btn btn-secondary" onClick={() => navigate('admin')} style={{ width: '100%', marginBottom: '1rem', border: '1px solid var(--color-accent)' }}>
          🛡️ {t('openAdminDashboard')}
        </button>
      )}

      <div style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--color-muted)' }}>{t('versionLine')}</div>
    </div>
  );
}

function SettingToggle({ title, desc, checked, onChange }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>{title}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{desc}</div>
      </div>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: 'var(--color-accent)' }} />
    </div>
  );
}

export default SettingsPage;
