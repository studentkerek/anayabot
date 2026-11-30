import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import {league} from '../game/league';
import { MATCH_STATUS } from '../constants/game';

function HomePage() {
  const { user, navigate, t } = useApp();
  const [statsUser,setStatsUser]=useState(user);
  const [publicMatches, setPublicMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMatches();
    api.getMe().then(d=>setStatsUser(d.user)).catch(()=>{});
  }, []);

  const fetchMatches = async () => {
    try {
      const data = await api.getMatches();
      setPublicMatches(data.matches || []);
    } catch (err) {
      console.error('Failed to fetch matches:', err);
    } finally {
      setLoading(false);
    }
  };

  const displayName = user?.username ? `@${user.username}` : user?.first_name || t('player');

  const rank=league(statsUser?.total_xp||0);
  const stats = [
    { label: t('matches'), value: statsUser?.total_matches ?? '—', icon: '🎮' },
    { label: t('wins'), value: statsUser?.wins ?? '—', icon: '🏆' },
    { label: t('level'), value: statsUser?.level ?? 1, icon: '⭐' },
  ];

  return (
    <div className="page" style={{ paddingTop: '1rem', paddingBottom: '5rem' }}>
      <div className="hero-card" style={{ textAlign: 'center', padding: '1.25rem 0 1.75rem', borderRadius: '1.25rem', marginBottom: '1.25rem' }}>
        <div style={{ fontSize: '3rem', marginBottom: '0.35rem' }}>🎲</div>
        <h1 style={{ fontSize: '1.9rem', fontWeight: '800', color: '#fff', marginBottom: '0.25rem' }}>Ludo Arena</h1>
        <p style={{ color: 'rgba(255,255,255,0.88)', fontSize: '0.9rem' }}>{t('welcomeBack', { name: displayName })}</p>

        <div className="league-chip">{rank.icon} {t(rank.key)}</div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginTop: '1.1rem', flexWrap: 'wrap' }}>
          {stats.map(s => (
            <div key={s.label} style={{ textAlign: 'center', minWidth: '72px' }}>
              <div style={{ fontSize: '1.1rem', color: '#fff' }}>{s.icon} <strong>{s.value}</strong></div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.82)' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <button className="btn btn-gold" onClick={()=>navigate('tournaments')}>🏆 {t('tournaments')}</button>
        <button className="btn btn-primary" onClick={() => navigate('create-match')} style={{ width: '100%', padding: '1rem', fontSize: '1rem' }}>
          🎮 {t('createNewMatch')}
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={() => navigate('join-match')} style={{ width: '100%' }}>
            🔗 {t('joinMatch')}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('spectate')} style={{ width: '100%' }}>
            👁 {t('spectate')}
          </button>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: '700', color: '#123' }}>🔴 {t('liveMatches')}</h2>
          <button onClick={fetchMatches} style={{
            background: 'white', border: '1px solid rgba(0,0,0,0.08)', borderRadius: '0.65rem', color: 'var(--color-muted)',
            padding: '0.35rem 0.75rem', fontSize: '0.8rem', cursor: 'pointer'
          }}>{t('refresh')}</button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem' }}><div className="loading-spinner" style={{ margin: '0 auto' }} /></div>
        ) : publicMatches.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-muted)', fontSize: '0.85rem' }}>{t('noLiveMatches')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {publicMatches.map(match => (
              <MatchCard key={match.id} match={match} onJoin={() => navigate('join-match', { roomCode: match.room_code })} onSpectate={() => navigate('game', { matchId: match.id, spectating: true })} t={t} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MatchCard({ match, onJoin, onSpectate, t }) {
  const statusColor = match.status === MATCH_STATUS.PLAYING ? '#e53e3e' : match.status === MATCH_STATUS.WAITING ? '#d69e2e' : '#718096';
  return (
    <div className="card card-hover" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: '700', fontSize: '0.95rem', marginBottom: '0.15rem', color: '#10233e' }}>{match.name || t('arenaMatch')}</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
          👥 {match.current_players}/{match.max_players} {t('players')} • {t('room')}: {match.room_code}
        </div>
        <div style={{ fontSize: '0.75rem', color: statusColor, fontWeight: '700', marginTop: '0.25rem', textTransform: 'capitalize' }}>{t(match.status)}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {match.status === MATCH_STATUS.WAITING ? (
          <button className="btn btn-primary" onClick={onJoin} style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>🚀 {t('joinMatch')}</button>
        ) : (
          <button className="btn btn-secondary" onClick={onSpectate} style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>👁 {t('watchLive')}</button>
        )}
      </div>
    </div>
  );
}

export default HomePage;
