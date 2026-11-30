import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useApp } from '../context/AppContext';
import LudoBoard from '../game/LudoBoard';
import ChatPanel from '../components/ChatPanel';
import api from '../services/api';
import {preference,unlockAudio,feedback} from '../game/preferences';
import {stepsFor,visualToken,captureSteps,sleep} from '../game/animation';
import { SOCKET_EVENTS, PLAYER_COLOR_STYLES, COLOR_EMOJI } from '../constants/game';

function GamePage() {
  const { user, socket, navigate, pageParams, t } = useApp();
  const { matchId, spectating } = pageParams;

  const [match, setMatch] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [validMoves, setValidMoves] = useState([]);
  const [animating,setAnimating]=useState(false);
  const [rollingColor,setRollingColor]=useState(null);
  const [reactions,setReactions]=useState({});
  const [diceFaces,setDiceFaces]=useState({});
  const [now,setNow]=useState(Date.now());
  const stateRef=useRef(null), queue=useRef(Promise.resolve()), alive=useRef(true), reactionTimer=useRef(null), pending=useRef(false);
  const updateState=state=>{stateRef.current=state;setGameState(state);};
  useEffect(()=>{alive.current=true;const tick=setInterval(()=>setNow(Date.now()),200);const unlock=()=>unlockAudio();window.addEventListener('pointerdown',unlock,{once:true});return()=>{alive.current=false;clearInterval(tick);clearTimeout(reactionTimer.current);window.removeEventListener('pointerdown',unlock);};},[]);
  const showReactions=items=>{clearTimeout(reactionTimer.current);setReactions(items);reactionTimer.current=setTimeout(()=>setReactions({}),2400);};
  const enqueue=fn=>{queue.current=queue.current.catch(()=>{}).then(async()=>{if(alive.current)await fn();}).catch(e=>{console.warn(e);if(alive.current){setAnimating(false);setRollingColor(null);setIsRolling(false);pending.current=false;}});};
  const [isRolling, setIsRolling] = useState(false);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [showChat, setShowChat] = useState(()=>preference('chatPreview',false));
  const [announcement, setAnnouncement] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Determine user's role and color in this match
  const myPlayer = useMemo(() => {
    if (!match?.players || !user?.id) return null;
    return match.players.find(p => p.userId === user.id);
  }, [match, user]);

  const isMyTurn = useMemo(() => {
    if (!gameState || !myPlayer || spectating || gameState.phase !== 'playing') return false;
    const currentP = gameState.players?.[gameState.currentPlayerIndex];
    return currentP?.userId === user?.id;
  }, [gameState, myPlayer, user, spectating]);

  const canRoll = useMemo(() => {
    return isMyTurn && !gameState?.diceRolled && !isRolling && !animating && !gameState?.boardState?.[myPlayer?.color]?.eliminated;
  }, [isMyTurn, gameState, isRolling, animating, myPlayer]);

  // Load initial match details
  useEffect(() => {
    if (!matchId) {
      navigate('home');
      return;
    }

    let isMounted = true;
    api.getMatch(matchId)
      .then(data => {
        if (!isMounted) return;
        setMatch(data.match);
        if (data.gameState && !stateRef.current) {
          updateState(data.gameState);
        }
      })
      .catch(err => {
        if (!isMounted) return;
        setErrorMsg(t('failedLoad'));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, [matchId, navigate]);

  // Socket room connection and game events
  useEffect(() => {
    if (!socket || !matchId) return;


    const handleMatchJoined = (payload) => {
      if (payload.match) setMatch(payload.match);
      if (payload.gameState) updateState(payload.gameState);
      pending.current=false;setAnimating(false);setIsRolling(false);setRollingColor(null);
      setValidMoves(payload.validMoves || []);
      if (typeof payload.spectatorCount === 'number') {
        setSpectatorCount(payload.spectatorCount);
      }
    };

    const handleDiceRolled = data => enqueue(async()=>{
      const color=data.gameState?.players?.find(p=>p.userId===data.userId)?.color;
      setAnimating(true);setValidMoves([]);setRollingColor(color);feedback('dice');
      await sleep(950);if(!alive.current)return;
      setRollingColor(null);setIsRolling(false);pending.current=false;
      setDiceFaces(old=>({...old,[color]:data.diceValue}));
      if(data.diceValue===6)showReactions({[color]:'😎'});
      if(data.gameState)updateState(data.gameState);
      setValidMoves(data.userId===user?.id?data.validMoves||[]:[]);
      setAnnouncement(`🎲 ${t('diceRolled',{name:data.username||t('player'),value:data.diceValue})}`);
      setAnimating(false);
    });
    const handleTokenMoved = data => enqueue(async()=>{
      const next=data.gameState, action=next?.lastAction;setAnimating(true);setValidMoves([]);pending.current=false;
      let visual=stateRef.current;
      if(visual&&action?.type==='token_moved'){
        for(const pos of stepsFor(action)){
          if(!alive.current)return;visual=visualToken(visual,action.color,action.tokenId,pos);setGameState(visual);feedback('move');await sleep(145);
        }
        const captures=[];
        for(const [color,board] of Object.entries(visual.boardState||{})){
          if(color===action.color)continue;
          for(const token of board.tokens||[]){const after=next.boardState?.[color]?.tokens?.find(x=>x.id===token.id);if(token.status==='active'&&after?.status==='home')captures.push({color,id:token.id,from:token.boardPosition});}
        }
        if(captures.length){feedback('capture');showReactions(Object.fromEntries([[action.color,'😄'],...captures.map(c=>[c.color,'😤'])]));setAnnouncement(`💥 ${t('captured')}`);
          for(const c of captures){for(const pos of captureSteps(c.color,c.from)){if(!alive.current)return;visual=visualToken(visual,c.color,c.id,pos);setGameState(visual);await sleep(25);}}
        }
      }
      if(!alive.current)return;if(next)updateState(next);setAnimating(false);if(data.automatic)setAnnouncement(t('autoMove'));
    });
    const handleTokenCaptured = ()=>{};
    const handleTurnChanged = data=>enqueue(async()=>{if(data.gameState)updateState(data.gameState);setValidMoves([]);});
    const handleMatchCompleted = data=>enqueue(async()=>{if(data.gameState)updateState(data.gameState);feedback('victory');setAnnouncement(`🏆 ${t('matchCompleted')}`);});
    const handleEliminated=data=>enqueue(async()=>{setValidMoves([]);pending.current=false;if(data.gameState)updateState(data.gameState);setAnnouncement(t('eliminatedPlayer',{name:data.username||t('player')}));setAnimating(false);});

    const handleSpectatorCount = (data) => {
      if (typeof data.count === 'number') setSpectatorCount(data.count);
    };

    const handleMoveError = (data) => {
      setIsRolling(false);pending.current=false;
      setAnnouncement(`⚠️ ${t('invalidMove')}`);
    };

    socket.on(SOCKET_EVENTS.MATCH_JOINED, handleMatchJoined);
    socket.on(SOCKET_EVENTS.DICE_ROLLED, handleDiceRolled);
    socket.on(SOCKET_EVENTS.TOKEN_MOVED, handleTokenMoved);
    socket.on(SOCKET_EVENTS.TOKEN_CAPTURED, handleTokenCaptured);
    socket.on(SOCKET_EVENTS.TURN_CHANGED, handleTurnChanged);
    socket.on(SOCKET_EVENTS.MATCH_COMPLETED, handleMatchCompleted);
    socket.on('game_over', handleMatchCompleted);
    socket.on('player_eliminated',handleEliminated);
    socket.on(SOCKET_EVENTS.SPECTATOR_COUNT_UPDATED, handleSpectatorCount);
    socket.on(SOCKET_EVENTS.MOVE_ERROR, handleMoveError);
    socket.on(SOCKET_EVENTS.ERROR, handleMoveError);
    const rejoin=()=>socket.emit(SOCKET_EVENTS.JOIN_MATCH_ROOM,{matchId,role:spectating?'spectator':'player'});
    socket.on('connect',rejoin);
    if(socket.connected)rejoin();

    return () => {
      socket.off(SOCKET_EVENTS.MATCH_JOINED, handleMatchJoined);
      socket.off(SOCKET_EVENTS.DICE_ROLLED, handleDiceRolled);
      socket.off(SOCKET_EVENTS.TOKEN_MOVED, handleTokenMoved);
      socket.off(SOCKET_EVENTS.TOKEN_CAPTURED, handleTokenCaptured);
      socket.off(SOCKET_EVENTS.TURN_CHANGED, handleTurnChanged);
      socket.off(SOCKET_EVENTS.MATCH_COMPLETED, handleMatchCompleted);
      socket.off('game_over',handleMatchCompleted);
      socket.off('player_eliminated',handleEliminated);
      socket.off(SOCKET_EVENTS.SPECTATOR_COUNT_UPDATED, handleSpectatorCount);
      socket.off(SOCKET_EVENTS.MOVE_ERROR, handleMoveError);
      socket.off(SOCKET_EVENTS.ERROR,handleMoveError);
      socket.off('connect',rejoin);
      socket.emit(SOCKET_EVENTS.LEAVE_MATCH_ROOM,{matchId});
    };
  }, [socket, matchId, spectating, user?.id, t]);

  const handleRollDice = useCallback(() => {
    if (!canRoll || !socket?.connected || pending.current) return;
    pending.current=true;
    unlockAudio();
    setIsRolling(true);
    socket.emit(SOCKET_EVENTS.ROLL_DICE, { matchId });
  }, [canRoll, socket, matchId]);

  const handleTokenClick = useCallback((token) => {
    if (!isMyTurn || !socket?.connected || animating || pending.current) return;
    unlockAudio();
    const move = validMoves.find(m => m.tokenId === token.id);
    if (!move) return;

    pending.current=true;
    socket.emit(SOCKET_EVENTS.MOVE_TOKEN, {
      matchId,
      tokenId: token.id,
      targetPosition: move.to
    });
  }, [isMyTurn, socket, validMoves, matchId, animating]);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '1rem' }}>
        <div className="loading-spinner" />
        <p style={{ color: 'var(--color-muted)' }}>{t('enteringArena')}</p>
      </div>
    );
  }

  if (errorMsg || !match) {
    return (
      <div className="page" style={{ paddingTop: '3rem', textAlign: 'center' }}>
        <p style={{ color: '#fc8181', marginBottom: '1.5rem' }}>{errorMsg || t('matchCouldNotBeFound')}</p>
        <button className="btn btn-secondary" onClick={() => navigate('home')}>{t('returnToArena')}</button>
      </div>
    );
  }

  const currentPlayer = gameState?.players?.[gameState?.currentPlayerIndex];
  const isSpectatorMode = spectating || !myPlayer;
  const eliminated=gameState?.boardState?.[myPlayer?.color]?.eliminated;
  const seconds=Math.max(0,Math.min(20,Math.ceil(((gameState?.deadline||now)-now)/1000)));
  const missed=gameState?.timeouts?.[user?.id]||0;
  const isGameOver = gameState?.phase === 'completed' || match?.status === 'completed';
  const displayWinners = (gameState?.winners && gameState.winners.length > 0)
    ? gameState.winners
    : (match?.winner_id ? [{ userId: match.winner_id, color: match.players?.find(p => p.userId === match.winner_id)?.color || 'red' }] : []);

  return (
    <div className="page game-page" style={{ position: 'relative' }}>
      {/* Top Bar */}
      <div className="game-toolbar" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.4rem 0',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        marginBottom: '0.5rem'
      }}>
        <button
          onClick={() => navigate('home')}
          style={{ background: 'none', border: 'none', color: 'var(--color-muted)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.2rem' }}
        >
          ✕
        </button>

        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>{match.name || t('arenaMatch')}</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--color-muted)' }}>{t('room')}: {match.room_code}</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{
            fontSize: '0.75rem',
            background: 'rgba(255,255,255,0.06)',
            padding: '0.2rem 0.5rem',
            borderRadius: '999px',
            color: 'var(--color-muted)'
          }}>
            👁 {spectatorCount}
          </span>
          <button
            onClick={() => setShowChat(!showChat)}
            style={{
              background: showChat ? 'var(--color-accent)' : 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: '0.5rem',
              color: 'white',
              padding: '0.3rem 0.6rem',
              cursor: 'pointer',
              fontSize: '0.85rem'
            }}
          >
            💬 {t('liveChat')}
          </button>
        </div>
      </div>

      {/* Spectator Banner if spectating */}
      {isSpectatorMode && (
        <div style={{
          background: 'rgba(49, 130, 206, 0.15)',
          border: '1px solid rgba(49, 130, 206, 0.3)',
          color: '#63b3ed',
          borderRadius: '0.5rem',
          padding: '0.4rem 0.75rem',
          fontSize: '0.8rem',
          textAlign: 'center',
          marginBottom: '0.5rem'
        }}>
          👁 {t('spectatorMode')}
        </div>
      )}

      <PlayerRow colors={['red','blue']} gameState={gameState} user={user} t={t} isGameOver={isGameOver} canRoll={canRoll} onRoll={handleRollDice} isRolling={isRolling} rollingColor={rollingColor} reactions={reactions} diceFaces={diceFaces}/>
      {/* Announcement Message */}
      {announcement && (
        <div className="game-announcement" style={{
          textAlign: 'center',
          fontSize: '0.8rem',
          color: '#ffd700',
          fontWeight: '600',
          marginBottom: '0.3rem',
          minHeight: '1.2rem'
        }}>
          {announcement}
        </div>
      )}

      {/* Center Board Area */}
      <div style={{ position: 'relative', width: '100%', marginBottom: '0.75rem' }}>
        <LudoBoard
          gameState={gameState}
          currentUserId={user?.id}
          onTokenClick={handleTokenClick}
          validMoves={animating?[]:validMoves}
          myColor={gameState?.players?.find(p=>p.userId===user?.id)?.color||myPlayer?.color}
        />
      </div>

      <PlayerRow colors={['yellow','green']} gameState={gameState} user={user} t={t} isGameOver={isGameOver} canRoll={canRoll} onRoll={handleRollDice} isRolling={isRolling} rollingColor={rollingColor} reactions={reactions} diceFaces={diceFaces}/>
      {/* Bottom Controls: Dice & Turn Info */}
      <div className="card game-controls" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        padding: '0.75rem'
      }}>
        <div style={{ textAlign: 'left' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{t('currentTurn')}</div>
          <div style={{ fontWeight: '700', fontSize: '0.95rem', color: currentPlayer ? PLAYER_COLOR_STYLES[currentPlayer.color]?.bg : 'inherit' }}>
            {isGameOver ? t('matchOver') : isMyTurn ? `🌟 ${t('yourTurn')}` : t('playerTurn',{name:currentPlayer?.username || t('player')})}
          </div>
          {!isGameOver && <div className="turn-clock"><strong>⏱ {seconds}s</strong><span>{t('chances')}: {Math.max(0,5-missed)}/5</span></div>}
          {eliminated&&<div className="eliminated-text">{t('eliminatedSelf')}</div>}
          {validMoves.length > 0 && isMyTurn && !animating && (
            <div style={{ fontSize: '0.75rem', color: '#48c78e', marginTop: '0.2rem' }}>
              {t('tapHighlighted')}
            </div>
          )}
        </div>

        {canRoll && <button className="btn btn-gold" onClick={handleRollDice} style={{padding:'.6rem'}}>{t('rollDice')}</button>}
        {isRolling && <span>{t('rolling')}</span>}
      </div>

      {/* Winner / Game Over Modal */}
      {isGameOver && !animating && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999,
          padding: '1rem'
        }}>
          <div className="card bounce-in" style={{
            maxWidth: '360px',
            width: '100%',
            textAlign: 'center',
            border: '2px solid var(--color-gold)',
            boxShadow: '0 0 30px rgba(245, 166, 35, 0.4)'
          }}>
            <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🏆</div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--color-gold)', marginBottom: '0.5rem' }}>
              {displayWinners[0]?.userId===user?.id?t('victory'):t('matchCompleted')}!
            </h2>
            <p style={{ color: 'var(--color-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
              {t('matchCompleted')}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
              {displayWinners.map((w, index) => (
                <div key={w.userId} style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.5rem 0.75rem',
                  background: 'rgba(255,255,255,0.04)',
                  borderRadius: '0.5rem',
                  border: index === 0 ? '1px solid var(--color-gold)' : 'none'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span>{index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '4️⃣'}</span>
                    <span style={{ fontWeight: '600', fontSize: '0.9rem' }}>
                      {COLOR_EMOJI[w.color]} {match.players?.find(p => p.userId === w.userId)?.username || t('player')}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-gold)' }}>
                    {w.disqualified?'0 XP':index===0?'+100 XP':'+25 XP'}
                  </span>
                </div>
              ))}
            </div>

            <button
              className="btn btn-primary"
              onClick={() => navigate(match.settings?.tournamentId?'tournaments':'home')}
              style={{ width: '100%', padding: '0.75rem' }}
            >
              {t('backToArena')}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Live Chat Overlay / Drawer */}
      {showChat && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: '55vh',
          zIndex: 100,
          background: 'var(--color-surface)',
          borderTop: '2px solid var(--color-accent)',
          borderTopLeftRadius: '1rem',
          borderTopRightRadius: '1rem',
          boxShadow: '0 -10px 25px rgba(0,0,0,0.5)',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.5rem 1rem',
            borderBottom: '1px solid rgba(255,255,255,0.08)'
          }}>
            <span style={{ fontWeight: '700', fontSize: '0.9rem' }}>{t('liveDiscussion')}</span>
            <button
              onClick={() => setShowChat(false)}
              style={{ background: 'none', border: 'none', color: 'var(--color-muted)', cursor: 'pointer', fontSize: '1.1rem' }}
            >
              ✕
            </button>
          </div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <ChatPanel matchId={matchId} socket={socket} />
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerRow({colors,gameState,user,t,isGameOver,canRoll,onRoll,isRolling,rollingColor,reactions,diceFaces}) {
 const faces=['','⚀','⚁','⚂','⚃','⚄','⚅'];
 return <div className="game-player-row">{colors.map(color=>{const p=gameState?.players?.find(x=>x.color===color);const isTurn=!!p&&!isGameOver&&gameState?.players?.[gameState.currentPlayerIndex]?.color===color;return <div key={color} className={`game-player-card ${isTurn?'current':''} ${gameState?.boardState?.[color]?.eliminated?'eliminated-card':''}`}><span className="player-dot" style={{background:PLAYER_COLOR_STYLES[color].bg}}/><span className="player-label">{p&&p.userId===user?.id?t('you'):p?.username||p?.first_name||(p?t('player'):t('noPlayer'))}</span><span className="player-reaction">{reactions[color]}</span><button type="button" className={`player-die ${(rollingColor===color||(isTurn&&isRolling))?'dice-slow':''}`} disabled={!(isTurn&&canRoll)} onClick={onRoll} aria-label={t('rollDice')}>{p?(rollingColor===color?'⚄':faces[diceFaces[color]]||(isTurn?'🎲':'')):''}</button></div>})}</div>;
}
export default GamePage;
