const HOME_START={red:100,blue:200,green:300,yellow:400};
const START={red:0,blue:13,green:26,yellow:39};
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function stepsFor(action){
 if(!action||action.type!=='token_moved')return [];
 const {color,from,to,diceValue}=action; if(from==null)return [to];
 let p=from;const steps=[];const base=HOME_START[color],entry=(START[color]+51)%52;
 for(let i=0;i<diceValue;i++){if(p==='center')break;if(p>=100)p=p+1===base+6?'center':p+1;else p=p===entry?base+1:(p+1)%52;steps.push(p);}
 return steps.at(-1)===to?steps:[to];
}
export function visualToken(state,color,id,pos){
 if(!state?.boardState?.[color])return state;
 const b=state.boardState[color];return {...state,boardState:{...state.boardState,[color]:{...b,tokens:b.tokens.map(t=>t.id!==id?t:{...t,status:pos===null?'home':pos==='center'?'finished':pos>=100?'safe':'active',boardPosition:typeof pos==='number'?pos:null,position:typeof pos==='number'?pos:null})}}};
}
export function captureSteps(color,from){const start=START[color];if(typeof from!=='number'||from>=52)return [null];const result=[];let p=from;while(p!==start){p=(p+51)%52;result.push(p);}return [...result,null];}
