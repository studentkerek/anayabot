import React from 'react';
import { useApp } from '../context/AppContext';
import { TOKEN_STATUS } from '../constants/game';
import { COLORS, PATH, HOME, BASE, SAFE } from './boardGeometry';
const colors={red:'#ef2929',blue:'#159de9',green:'#09aa51',yellow:'#f8d51d'};
const key=([r,c])=>`${r},${c}`;
const pathCells=new Map(PATH.map((p,i)=>[key(p),i]));
const homeCells=new Map(COLORS.flatMap(c=>HOME[c].map(p=>[key(p),c])));
function Token({token,color,valid,onClick,base=false,style={}}){
 const {t}=useApp();
 return <button type="button" disabled={!valid} aria-label={t(valid?'moveToken':'tokenLabel',{number:token.id+1})} className={`ludo-token ${valid?'token-ready':''} ${base?'base-token':''}`} style={{'--pawn':colors[color],...style}} onClick={()=>onClick?.(token)}><span className="pawn-shadow"/><span className="pawn-body"><span/></span></button>;
}
export default function LudoBoard({gameState,currentUserId,onTokenClick,validMoves=[],myColor}){
 const {t}=useApp(); if(!gameState)return null;
 const board=gameState.boardState||{};
 const active=gameState.players?.[gameState.currentPlayerIndex]?.color;
 const valid=new Set(validMoves.map(m=>String(m.tokenId)));
 const tokens=new Map();
 for(const color of COLORS){for(const token of (board[color]?.eliminated?[]:board[color]?.tokens||[])){let p;
   if(token.status===TOKEN_STATUS.ACTIVE)p=PATH[token.boardPosition];
   if(token.status===TOKEN_STATUS.SAFE)p=HOME[color]?.[token.boardPosition-({red:100,blue:200,green:300,yellow:400}[color])-1];
   if(p){let k=key(p);if(!tokens.has(k))tokens.set(k,[]);tokens.get(k).push({...token,color});}
 }}
 return <div className="classic-board" aria-label="Ludo">
  <div className="classic-grid">{Array.from({length:225},(_,i)=>{const r=Math.floor(i/15),c=i%15,k=key([r,c]);const base=(r<6||r>8)&&(c<6||c>8),center=r>=6&&r<=8&&c>=6&&c<=8;
    const idx=pathCells.get(k),home=homeCells.get(k),start=idx!==undefined&&idx%13===0?COLORS[idx/13]:null;
    if(base||center)return <div key={k}/>;
    return <div key={k} className="classic-cell" style={{background:home?colors[home]:start?colors[start]:'#fff'}}>{SAFE.has(idx)&&!start&&<span className="safe-star">☆</span>}{start&&<span className="safe-star">★</span>}</div>;
  })}</div>
  <div className="classic-center"/>
  {COLORS.map(color=>{const [r,c]=BASE[color];const player=board[color];const name=player?.userId===currentUserId?t('you'):(player?.username||gameState.players?.find(p=>p.color===color)?.first_name|| (player?t('player'):t('noPlayer')));return <div key={color} className={`classic-base ${active===color?'active-base':''}`} style={{left:`${(c-2.5)/15*100}%`,top:`${(r-2.5)/15*100}%`,background:colors[color]}}><div className="base-name">{name}</div><div className="base-inner">{Array.from({length:4},(_,i)=>{const tok=!player?.eliminated&&player?.tokens?.find(x=>x.id===i&&x.status===TOKEN_STATUS.HOME);return <div key={i} className="base-slot" style={{'--pawn':colors[color]}}>{tok&&<Token token={{...tok,color}} color={color} valid={color===myColor&&valid.has(String(tok.id))} onClick={onTokenClick} base/>}</div>})}</div><small className="base-finished">{player?`${player.finishedTokens||0}/4`:''}</small></div>})}
  {[...tokens].map(([k,items])=>{const [r,c]=k.split(',').map(Number);return <div key={k} className="path-token-group" style={{left:`${c/15*100}%`,top:`${r/15*100}%`}}>{items.map((token,i)=><Token key={`${token.color}-${token.id}`} token={token} color={token.color} valid={token.color===myColor&&valid.has(String(token.id))} onClick={onTokenClick} style={items.length>1?{width:'66%',height:'78%',transform:`translate(${(i%2)*25-12}%,${Math.floor(i/2)%2*16-8}%)`,zIndex:token.color===myColor?5:2}: {}}/>)}</div>})}
 </div>;
}
