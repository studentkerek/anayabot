const router=require('express').Router();
const {randomUUID}=require('crypto');
const {requireAuth}=require('../middleware/auth');
const service=require('../services/matchService');
const tournaments=new Map();
const busy=new Set();
function publicTournament(t){return JSON.parse(JSON.stringify(t));}
function member(user){return {id:user.id,name:user.username||user.first_name||'Player'};}
async function nextRound(t,ids){
 if(ids.length===1){t.status='completed';t.winner=ids[0];return;}
 const round={number:t.rounds.length+1,pairs:[]}; t.rounds.push(round);
 for(let i=0;i<ids.length;i+=2){
   const a=ids[i],b=ids[i+1];if(!b){round.pairs.push({players:[a],winner:a,status:'completed'});continue;}
   const pair={players:[a,b],status:'waiting',matchId:null,winner:null,ready:[]};round.pairs.push(pair);
   const match=await service.createMatch(a,{name:`${t.name} · ${round.number}`,maxPlayers:2,visibility:'private',settings:{tournamentId:t.id}});
   await service.joinMatch(match.id,b);pair.matchId=match.id;
 }
 t.status='playing';
}
service.onMatchCompleted((match,winners)=>{
 const id=match.settings?.tournamentId;if(!id)return;const t=tournaments.get(id);if(!t||t.status!=='playing')return;
 const round=t.rounds.at(-1),pair=round.pairs.find(p=>p.matchId===match.id);if(!pair||pair.status==='completed')return;
 pair.winner=winners[0]?.userId;pair.status='completed';
 if(round.pairs.every(p=>p.status==='completed')&&!busy.has(id)){
   busy.add(id);nextRound(t,round.pairs.map(p=>p.winner).filter(Boolean)).catch(e=>{t.status='cancelled';console.error(e);}).finally(()=>busy.delete(id));
 }
});
router.use(requireAuth);
router.get('/',(req,res)=>res.json({tournaments:[...tournaments.values()].reverse().slice(0,80).map(publicTournament)}));
router.post('/',(req,res)=>{
 const cap=Number(req.body.capacity);if(![2,4,8,16].includes(cap))return res.status(400).json({error:'Invalid capacity'});
 if(tournaments.size>=200)return res.status(400).json({error:'Tournament limit'});
 const name=String(req.body.name||'Ludo Cup').trim().slice(0,50)||'Ludo Cup';
 const t={id:randomUUID(),name,capacity:cap,host:req.user.id,players:[member(req.user)],rounds:[],status:'waiting',winner:null};tournaments.set(t.id,t);res.json({tournament:publicTournament(t)});
});
router.post('/:id/join',(req,res)=>{
 const t=tournaments.get(req.params.id);if(!t||t.status!=='waiting')return res.status(400).json({error:'Registration closed'});
 if(t.players.some(p=>p.id===req.user.id))return res.json({tournament:publicTournament(t)});
 if(t.players.length>=t.capacity)return res.status(400).json({error:'Tournament full'});
 t.players.push(member(req.user));res.json({tournament:publicTournament(t)});
});
router.post('/:id/start',async(req,res)=>{
 const t=tournaments.get(req.params.id);if(!t||t.host!==req.user.id||t.status!=='waiting'||t.players.length<2||busy.has(t.id))return res.status(400).json({error:'Cannot start'});
 busy.add(t.id);t.status='starting';try{await nextRound(t,t.players.map(p=>p.id));res.json({tournament:publicTournament(t)});}catch(e){t.status='cancelled';console.error(e);res.status(500).json({error:'Tournament start failed'});}finally{busy.delete(t.id);}
});
// Both paired users must confirm readiness. Then the real match starts.
router.post('/:id/ready',async(req,res)=>{
 const t=tournaments.get(req.params.id),round=t?.rounds.at(-1);const pair=round?.pairs.find(p=>p.matchId===req.body.matchId&&p.players.includes(req.user.id));
 if(!pair||t.status!=='playing'||!pair.matchId||pair.status==='completed')return res.status(400).json({error:'Match unavailable'});
 if(!pair.ready.includes(req.user.id))pair.ready.push(req.user.id);
 if(pair.status==='waiting'&&pair.ready.length===2){pair.status='starting';try{await service.startMatch(pair.matchId,pair.players[0]);pair.status='playing';}catch(e){pair.status='waiting';console.error(e);return res.status(500).json({error:'Match start failed'});}}
 res.json({tournament:publicTournament(t)});
});
module.exports=router;
