export function league(xp=0){return xp>=3000?{key:'goldLeague',icon:'🥇',next:null}:xp>=1000?{key:'silverLeague',icon:'🥈',next:3000}:{key:'bronzeLeague',icon:'🥉',next:1000};}
