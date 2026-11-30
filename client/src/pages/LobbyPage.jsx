import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import { SOCKET_EVENTS, PLAYER_COLOR_STYLES, COLOR_EMOJI } from '../constants/game';

function LobbyPage() {
  const { user, socket, navigate, pageParams, t } = useApp();
  const { matchId } = pageParams;
  
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);

  const isCreator = match?.creator_id === user?.id;

  useEffect(() => {
    if (!matchId) { navigate('home'); return; }
    let active = true, seq = 0;
    const sync = async () => {
      const n = ++seq;
      try {
        const {match: m} = await api.getMatch(matchId);
        if (!active || n !== seq) return;
        setMatch(m);
        if (m?.status === 'playing' || m?.status === 'completed') {
          const member = m.players?.some(p => p.userId === user?.id && p.status !== 'left');
          navigate('game', {matchId, spectating: !member});
        }
      } catch (err) { console.warn('Lobby sync:', err.message); }
      finally { if (active && n === seq) setLoading(false); }
    };
    const join = () => {
      socket?.emit(SOCKET_EVENTS.JOIN_MATCH_ROOM, {matchId});
      sync();
    };
    const events = ['match_joined','player_status_changed','player_connected','player_disconnected','player_ready_changed','match_started'];
    events.forEach(e => socket?.on(e, sync));
    socket?.on('connect', join);
    if (socket?.connected) join(); else sync();
    const timer = setInterval(sync, 30000);
    const focus = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', focus);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', focus);
      events.forEach(e => socket?.off(e, sync));
      socket?.off('connect', join);
    };
  }, [socket, matchId, navigate, user?.id]);

  const startMatch = async () => {
    setStarting(true);
    try {
      await api.startMatch(matchId);
      navigate('game', { matchId });
    } catch (err) {
      alert(t('failedStart'));
    } finally {
      setStarting(false);
    }
  };

  const leaveMatch = async () => {
    try {
      await api.leaveMatch(matchId);
      socket?.emit(SOCKET_EVENTS.LEAVE_MATCH_ROOM,{matchId});
    } catch (err) {}
    navigate('home');
  };

  const copyRoomCode = async () => {
    try { await navigator.clipboard.writeText(match?.room_code || ''); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt(t('roomCode'), match?.room_code || ''); }
  };
  const inviteFriends = () => {
    const bot = (import.meta.env.VITE_BOT_USERNAME || 'LudoSostav_bot').replace(/^@/, '');
    const url = `https://t.me/${bot}?start=${encodeURIComponent(match.id)}`;
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t('inviteText', {code:match.room_code}))}`;
    if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(share);
    else window.open(share, '_blank', 'noopener,noreferrer');
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="page" style={{ textAlign: 'center', paddingTop: '4rem' }}>
        <p>{t('matchNotFound')}</p>
        <button className="btn btn-primary" onClick={() => navigate('home')} style={{ marginTop: '1rem' }}>
          {t('goHome')}
        </button>
      </div>
    );
  }

  const players = (match.players || []).filter(p => p.status !== "left");
  const emptySlots = Math.max(0, match.max_players - players.length);
  const canStart = isCreator && players.length >= 2;

  return (
    <div className="page" style={{ paddingTop: '1rem' }}>
      {/* Header */}
      <div className="page-header">
        <button
          onClick={leaveMatch}
          style={{ background: 'none', border: 'none', color: 'var(--color-muted)', cursor: 'pointer', fontSize: '1.2rem' }}
        >
          ←
        </button>
        <div>
          <h1 style={{ fontSize: '1.1rem', fontWeight: '700' }}>{match.name}</h1>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{t('waitingPlayers')}</p>
        </div>
      </div>

      {/* Room code */}
      <div className="card" style={{ textAlign: 'center', marginBottom: '1rem' }}>
        <p style={{ fontSize: '0.8rem', color: 'var(--color-muted)', marginBottom: '0.5rem' }}>{t('roomCode')}</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
          <span style={{
            fontSize: '2rem',
            fontWeight: '800',
            letterSpacing: '0.3em',
            color: 'var(--color-gold)',
            fontFamily: 'monospace'
          }}>
            {match.room_code}
          </span>
          <button
            onClick={copyRoomCode}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '0.5rem',
              color: copied ? '#48c78e' : 'var(--color-muted)',
              padding: '0.4rem 0.75rem',
              cursor: 'pointer',
              fontSize: '0.8rem'
            }}
          >
            {copied ? `✓ ${t('copied')}` : `📋 ${t('copy')}`}
          </button>
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--color-muted)', marginTop: '0.5rem' }}>
          {t('shareCode')}
        </p>
        <button className="btn btn-secondary" style={{width:'100%',marginTop:'0.7rem'}} onClick={inviteFriends}>✉️ {t('invite')}</button>
      </div>

      {/* Players */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '1rem', color: 'var(--color-muted)' }}>
          {t('players')} ({players.length}/{match.max_players})
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {players.map((player, i) => {
            const style = PLAYER_COLOR_STYLES[player.color];
            const isMe = player.userId === user?.id;
            return (
              <div key={player.userId} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem',
                background: `${style.bg}15`,
                borderRadius: '0.75rem',
                border: `1px solid ${style.bg}44`
              }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: style.bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold',
                  fontSize: '0.8rem'
                }}>
                  {COLOR_EMOJI[player.color]}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>
                    {player.username ? `@${player.username}` : player.first_name || t('player')}
                    {isMe && <span style={{ color: 'var(--color-gold)', fontSize: '0.7rem', marginLeft: '0.4rem' }}>({t('you')})</span>}
                    {i === 0 && <span style={{ color: 'var(--color-muted)', fontSize: '0.7rem', marginLeft: '0.4rem' }}>👑 {t('host')}</span>}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: style.bg, textTransform: 'capitalize' }}>
                    {t(player.color)} {t('team')}
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#48c78e' }}>✓ {t('ready')}</div>
              </div>
            );
          })}

          {/* Empty slots */}
          {Array.from({ length: emptySlots }).map((_, i) => (
            <div key={`empty-${i}`} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: '0.75rem',
              border: '1px dashed rgba(255,255,255,0.1)'
            }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.1rem'
              }}>
                ?
              </div>
              <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>{t('waitingPlayer')}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {isCreator ? (
          <button
            className="btn btn-primary"
            onClick={startMatch}
            disabled={!canStart || starting}
            style={{ width: '100%', padding: '1rem' }}
          >
            {starting ? t('starting') : 
             canStart ? `🚀 ${t('startMatch')}` : 
             `⏳ ${t('needTwo')}`}
          </button>
        ) : (
          <div className="card" style={{ textAlign: 'center', color: 'var(--color-muted)' }}>
            {t('waitingHost')}
          </div>
        )}
        <button
          className="btn btn-secondary"
          onClick={leaveMatch}
          style={{ width: '100%' }}
        >
          {t('leaveLobby')}
        </button>
      </div>
    </div>
  );
}

export default LobbyPage;

