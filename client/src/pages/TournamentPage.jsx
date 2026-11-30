import React,{useEffect,useState} from 'react';
import {useApp} from '../context/AppContext';
import api from '../services/api';
export default function TournamentPage(){
 const {user,t,navigate}=useApp(),[items,setItems]=useState([]),[name,setName]=useState(''),[cap,setCap]=useState(16),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const load=async()=>{try{const d=await api.get('/tournaments');setItems(d.tournaments||[]);}catch{setError(true);}};
 useEffect(()=>{load();const timer=setInterval(load,7000);return()=>clearInterval(timer);},[]);
 const action=async(path,body)=>{setBusy(true);setError(false);try{await api.post('/tournaments'+path,body);await load();}catch{setError(true);}finally{setBusy(false);}};
 return <div className="page" style={{paddingTop:'1rem',paddingBottom:'5rem',gap:12}}><div className="page-header"><button className="btn btn-secondary" onClick={()=>navigate('home')}>←</button><h1>🏆 {t('tournaments')}</h1></div>
 <div className="card"><h3>{t('newTournament')}</h3><input className="input" value={name} onChange={e=>setName(e.target.value)} placeholder={t('tournamentName')} maxLength={50}/><div style={{display:'flex',gap:6,margin:'10px 0'}}>{[2,4,8,16].map(n=><button key={n} className={'btn '+(cap===n?'btn-primary':'btn-secondary')} style={{padding:8,flex:1}} onClick={()=>setCap(n)}>{n}</button>)}</div><button className="btn btn-primary" disabled={busy} onClick={()=>action('',{name,capacity:cap})}>{t('newTournament')}</button></div>
 {error&&<p role="alert">{t('tournamentError')}</p>}{items.length===0&&<p>{t('noTournaments')}</p>}
 {items.map(x=>{const joined=x.players.some(p=>p.id===user?.id),round=x.rounds.at(-1),label=id=>x.players.find(p=>p.id===id)?.name||'—';return <div key={x.id} className="card tournament-card"><h3>{x.name}</h3><p>{x.players.length}/{x.capacity} · {t(x.status)}</p><p style={{fontSize:12}}>{x.players.map(p=>p.name).join(' · ')}</p>
 {x.status==='waiting'&&!joined&&<button className="btn btn-primary" disabled={busy||x.players.length>=x.capacity} onClick={()=>action(`/${x.id}/join`)}>{t('joinTournament')}</button>}
 {x.status==='waiting'&&x.host===user?.id&&<button className="btn btn-gold" disabled={busy||x.players.length<2} onClick={()=>action(`/${x.id}/start`)}>{t('startMatch')}</button>}
 {x.winner&&<strong>🏆 {t('champion')}: {label(x.winner)}</strong>}
 {x.rounds.map(r=><section key={r.number} className="tournament-round"><strong>{t('round')} {r.number}</strong>{r.pairs.map((p,i)=><div key={i} className="tournament-pair"><div>{p.players.map(label).join(' ⚔ ')} {p.winner&&` · 🏆 ${label(p.winner)}`}</div>{r===round&&p.players.includes(user?.id)&&p.status==='waiting'&&<button disabled={busy||p.ready.includes(user.id)} className="btn btn-primary" onClick={()=>action(`/${x.id}/ready`,{matchId:p.matchId})}>{p.ready.includes(user.id)?t('waitingPlayer'):t('ready')}</button>}{p.status==='playing'&&p.players.includes(user?.id)&&<button className="btn btn-gold" onClick={()=>navigate('game',{matchId:p.matchId})}>{t('play')}</button>}</div>)}</section>)}
 </div>})}</div>;
}
