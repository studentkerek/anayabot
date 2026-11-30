export function preference(key,defaultValue=true){try{const value=localStorage.getItem('ludo_'+key);return value===null?defaultValue:value==='true';}catch{return defaultValue;}}
export function savePreference(key,value){try{localStorage.setItem('ludo_'+key,String(value));}catch{}}
let context;
export function unlockAudio(){try{if(!preference('sound'))return;const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;context ||=new Audio();if(context.state==='suspended')context.resume().catch(()=>{});}catch{}}
export function feedback(event){
 if(preference('vibration'))try{const h=window.Telegram?.WebApp?.HapticFeedback;if(h)event==='victory'?h.notificationOccurred('success'):h.impactOccurred(event==='capture'?'medium':'light');else navigator.vibrate?.(event==='capture'?45:15);}catch{}
 if(!preference('sound')||!context||context.state!=='running')return;
 try{const notes=event==='victory'?[523,659,784]:event==='capture'?[320,190,110]:event==='move'?[190]:[440,660];notes.forEach((freq,i)=>{const osc=context.createOscillator(),g=context.createGain(),now=context.currentTime+i*.085;osc.frequency.value=freq;osc.type=event==='move'?'triangle':'sine';g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.08,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+.075);osc.connect(g);g.connect(context.destination);osc.start(now);osc.stop(now+.085);});}catch{}
}
