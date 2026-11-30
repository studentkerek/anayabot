const { 
  processDiceRoll, 
  processMove, 
  getPublicGameState, getValidMoves, timeoutMove 
} = require('../game/ludoEngine');
const { 
  getGameState, 
  saveGameState, 
  saveMove, 
  completeMatch,
  leaveMatch,
  getMatchById, onLobbyChanged, activeGameStates
} = require('../services/matchService');
const { 
  findUserByTelegramId,
  createOrUpdateUser,
  addSpectator,
  removeSpectator,
  addComment,
  addReaction,
  findMatchById,
  updateMatchDoc,
  models,
  memoryStore
} = require('../database/db');
const { verifyTelegramInitData } = require('../middleware/auth');

// Track connected sockets per match
const matchConnections = new Map(); // matchId -> Set of socket IDs
const socketToUser = new Map(); // socketId -> { userId, matchId, role }

function initializeSocketHandlers(io) {
  onLobbyChanged(match=>io.to(`match:${match.id}`).emit('player_status_changed',{matchId:match.id}));
  const locks = new Set();
  const locked = async (id,fn)=>{if(locks.has(id))return false;locks.add(id);try{await fn();return true;}finally{locks.delete(id);}};
  const broadcast = (id,event,data)=>io.to(`match:${id}`).emit(event,data);
  async function roll(id,state,userId,username,automatic=false){
    const result=processDiceRoll(state,userId); if(!result.success)return result;
    result.gameState.deadline=Date.now()+21000;
    await saveGameState(id,result.gameState);
    broadcast(id,'dice_rolled',{userId,username,diceValue:result.diceValue,validMoves:result.validMoves,autoAdvanced:result.autoAdvanced,automatic,gameState:getPublicGameState(result.gameState)});
    await saveMove(id,userId,{turnNumber:state.turnNumber,type:'dice_roll',diceValue:result.diceValue}).catch(console.error);
    return result;
  }
  async function applyMove(id,state,result,userId,username,tokenId,targetPosition){
    if(!result?.success)return result;
    result.gameState.deadline=result.gameOver?null:Date.now()+20000+Math.min(1800, (state.diceValue||1)*160+(result.captured?400:0));
    await saveGameState(id,result.gameState);
    broadcast(id,result.eliminated?'player_eliminated':'token_moved',{userId,username,tokenId,targetPosition,captured:result.captured,automatic:!!result.automatic,gameState:getPublicGameState(result.gameState)});
    if(result.gameOver){await completeMatch(id,result.winners);broadcast(id,'game_over',{winners:result.winners,gameState:getPublicGameState(result.gameState)});}
    await saveMove(id,userId,{turnNumber:state.turnNumber,type:result.eliminated?'timeout_eliminated':'move',diceValue:state.diceValue,tokenId,from:result.gameState.lastAction?.from,to:targetPosition,captured:result.captured}).catch(console.error);
    return result;
  }
  const clock=setInterval(()=>{
    for(const [id,state] of activeGameStates){
      if(state.phase!=='playing'||!state.deadline||state.deadline>Date.now())continue;
      locked(id,async()=>{
        const current=await getGameState(id);if(!current||current.phase!=='playing'||current.deadline>Date.now())return;
        const player=current.players[current.currentPlayerIndex];if(!player)return;
        if(!current.diceRolled) await roll(id,current,player.userId,player.username,true);
        else { const result=timeoutMove(current); if(result)await applyMove(id,current,result,player.userId,player.username,result.tokenId,result.targetPosition); }
      }).catch(e=>console.error('Turn clock:',e.message));
    }
  },250);clock.unref?.();
  io.use(async (socket, next) => {
    try {
      const initData = socket.handshake.auth?.initData;
      const isDev = process.env.NODE_ENV !== 'production';
      const isGuest = isDev && (!initData || initData === 'dev_bypass' || initData.startsWith('browser_guest') || !process.env.TELEGRAM_BOT_TOKEN);

      // Development / Browser guest bypass
      if (isGuest) {
        const guestSuffix = (initData && initData.startsWith('browser_guest:'))
          ? initData.split(':')[1]
          : 'guest';

        const numericGuestId = Math.abs(
          guestSuffix.split('').reduce((acc, char) => ((acc << 5) - acc) + char.charCodeAt(0), 0)
        ) % 900000000 + 100000000;

        const user = await createOrUpdateUser({
          id: numericGuestId,
          first_name: 'Guest Player',
          username: `guest_${guestSuffix.slice(-4)}`,
          language_code: 'en'
        });
        socket.userId = user.id || user._id;
        socket.username = user.username || user.first_name;
        socket.telegramId = numericGuestId;
        return next();
      }

      const telegramUser = verifyTelegramInitData(initData);
      if (!telegramUser || telegramUser.is_bot) {
        return next(new Error('Invalid authentication'));
      }

      let user = await findUserByTelegramId(telegramUser.id);
      if (!user) {
        user = await createOrUpdateUser(telegramUser);
      }
      
      if (user.is_banned) {
        return next(new Error('Account banned'));
      }

      socket.userId = user.id || user._id;
      socket.username = user.username || user.first_name;
      socket.telegramId = telegramUser.id;
      next();
    } catch (error) {
      console.error('Socket auth error:', error);
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id} (user: ${socket.username})`);

    // ===== MATCH ROOM EVENTS =====

    socket.on('join_match_room', async ({ matchId, role = 'player' }) => {
      try {
        if (!matchId) {
          return socket.emit('error', { message: 'matchId is required' });
        }

        const match = await getMatchById(matchId);
        if (!match) {
          return socket.emit('error', { message: 'Match not found' });
        }

        // Join Socket.IO room
        socket.join(`match:${matchId}`);
        
        // Track connection
        if (!matchConnections.has(matchId)) {
          matchConnections.set(matchId, new Set());
        }
        matchConnections.get(matchId).add(socket.id);
        socketToUser.set(socket.id, { userId: socket.userId, matchId, role });

        // If spectator, record in DB
        if (role === 'spectator') {
          await addSpectator(matchId, socket.userId);
        }

        // Send current match state
        const gameState = await getGameState(matchId);
        if(gameState?.phase==='playing'&&!gameState.deadline){gameState.deadline=Date.now()+20000;await saveGameState(matchId,gameState);}
        socket.emit('match_joined', {
          match,
          gameState: gameState ? getPublicGameState(gameState) : null,
          role,
          validMoves: gameState?.diceRolled && gameState.players?.[gameState.currentPlayerIndex]?.userId===socket.userId ? getValidMoves(gameState,gameState.players[gameState.currentPlayerIndex].color,gameState.diceValue) : []
        });

        // Notify others
        socket.to(`match:${matchId}`).emit('player_connected', {
          userId: socket.userId,
          username: socket.username,
          role
        });

        console.log(`User ${socket.username} joined match room ${matchId} as ${role}`);
      } catch (error) {
        console.error('join_match_room error:', error);
        socket.emit('error', { message: 'Failed to join match room' });
      }
    });

    socket.on('leave_match_room', async ({ matchId } = {}) => {
      try {
        socket.leave(`match:${matchId}`);
        
        if (matchConnections.has(matchId)) {
          matchConnections.get(matchId).delete(socket.id);
          if (matchConnections.get(matchId).size === 0) {
            matchConnections.delete(matchId);
          }
        }
        
        const userInfo = socketToUser.get(socket.id);
        socketToUser.delete(socket.id);

        if (userInfo?.role === 'spectator') {
          await removeSpectator(matchId, socket.userId);
        }

        socket.to(`match:${matchId}`).emit('player_disconnected', {
          userId: socket.userId,
          username: socket.username
        });
      } catch (error) {
        console.error('leave_match_room error:', error);
      }
    });

    // ===== GAME EVENTS =====

    socket.on('roll_dice', async ({matchId}={})=>{
      try{if(!socket.rooms.has(`match:${matchId}`))return;
        if(!await locked(matchId,async()=>{const state=await getGameState(matchId);if(!state)return socket.emit('error',{message:'Game state not found'});const r=await roll(matchId,state,socket.userId,socket.username);if(!r.success)socket.emit('error',{message:r.error});}))socket.emit('error',{message:'Please retry'});
      }catch(e){socket.emit('error',{message:'Failed to roll dice'});console.error(e);}
    });
    socket.on('move_token',async ({matchId,tokenId,targetPosition}={})=>{
      try{if(!socket.rooms.has(`match:${matchId}`))return;
        if(!await locked(matchId,async()=>{const state=await getGameState(matchId);if(!state)return socket.emit('error',{message:'Game state not found'});const r=processMove(state,socket.userId,tokenId,targetPosition);if(!r.success)return socket.emit('error',{message:r.error});await applyMove(matchId,state,r,socket.userId,socket.username,tokenId,targetPosition);}))socket.emit('error',{message:'Please retry'});
      }catch(e){socket.emit('error',{message:'Failed to process move'});console.error(e);}
    });

    // ===== CHAT EVENTS =====

    socket.on('send_message', async ({ matchId, message, messageType = 'text' }) => {
      try {
        if (!message || message.trim().length === 0) {
          return socket.emit('error', { message: 'Message cannot be empty' });
        }

        if (message.length > 500) {
          return socket.emit('error', { message: 'Message too long (max 500 chars)' });
        }

        const comment = await addComment({
          match_id: matchId,
          user_id: socket.userId,
          username: socket.username,
          message: message.trim(),
          message_type: messageType
        });

        io.to(`match:${matchId}`).emit('new_message', {
          id: comment.id || comment._id,
          userId: socket.userId,
          username: socket.username,
          message: comment.message,
          messageType: comment.message_type,
          createdAt: comment.created_at
        });

      } catch (error) {
        console.error('send_message error:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    socket.on('add_reaction', async ({ commentId, emoji }) => {
      try {
        const validEmojis = ['👍', '👎', '😂', '🎉', '😮', '😢', '🔥', '💯'];
        if (!validEmojis.includes(emoji)) {
          return socket.emit('error', { message: 'Invalid emoji' });
        }

        const comment = await addReaction(commentId, socket.userId, emoji);
        if (comment) {
          io.to(`match:${comment.match_id}`).emit('reaction_added', {
            commentId,
            userId: socket.userId,
            emoji
          });
        }
      } catch (error) {
        console.error('add_reaction error:', error);
        socket.emit('error', { message: 'Failed to add reaction' });
      }
    });

    // ===== LOBBY EVENTS =====

    socket.on('join_lobby', () => {
      socket.join('lobby');
    });

    socket.on('leave_lobby', () => {
      socket.leave('lobby');
    });

    // ===== PLAYER READY =====

    socket.on('player_ready', async ({ matchId, isReady }) => {
      try {
        const match = await findMatchById(matchId);
        if (match) {
          const players = (match.players || []).map(p => {
            if (p.userId === socket.userId) {
              return { ...p, isReady: !!isReady };
            }
            return p;
          });
          await updateMatchDoc(matchId, { players });
        }

        io.to(`match:${matchId}`).emit('player_ready_changed', {
          userId: socket.userId,
          username: socket.username,
          isReady
        });
      } catch (error) {
        console.error('player_ready error:', error);
        socket.emit('error', { message: 'Failed to update ready status' });
      }
    });

    // ===== DISCONNECT =====

    socket.on('disconnect', async (reason) => {
      console.log(`Socket disconnected: ${socket.id} (${socket.username}) - ${reason}`);
      
      const userInfo = socketToUser.get(socket.id);
      if (userInfo) {
        const { matchId, role } = userInfo;
        
        // Clean up tracking
        if (matchConnections.has(matchId)) {
          matchConnections.get(matchId).delete(socket.id);
        }
        socketToUser.delete(socket.id);

        // Notify room
        io.to(`match:${matchId}`).emit('player_disconnected', {
          userId: socket.userId,
          username: socket.username,
          reason
        });

        // Update spectator record
        if (role === 'spectator') {
          await removeSpectator(matchId, socket.userId).catch(console.error);
        }
      }
    });
  });

  return { matchConnections, socketToUser };
}

async function addSystemMessage(matchId, message, io) {
  try {
    const comment = await addComment({
      match_id: matchId,
      user_id: 'system',
      username: 'System',
      message,
      is_system: true,
      message_type: 'system'
    });

    if (comment && io) {
      io.to(`match:${matchId}`).emit('new_message', {
        id: comment.id || comment._id,
        userId: null,
        username: 'System',
        message,
        messageType: 'system',
        isSystem: true,
        createdAt: comment.created_at
      });
    }
  } catch (error) {
    console.error('addSystemMessage error:', error);
  }
}

module.exports = { initializeSocketHandlers, addSystemMessage };
