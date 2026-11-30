const assert=require('assert');const E=require('../src/game/ludoEngine');
let s=E.initializeGameState([{userId:'a'},{userId:'b'}]);assert.deepEqual(s.players.map(p=>p.color),['red','green']);
for(let i=0;i<5;i++){s.currentPlayerIndex=0;s.diceRolled=true;s.diceValue=6;const r=E.timeoutMove(s);assert(r.success);s=r.gameState;assert.equal(s.timeouts.a,i+1);if(i<4)assert(r.automatic);else {assert(r.eliminated);assert(r.gameOver);assert.equal(r.winners[0].userId,'b');assert(r.winners[1].disqualified);}}
const x=E.initializeGameState([{userId:'a'},{userId:'b'}]);x.diceRolled=true;x.diceValue=2;assert.equal(E.timeoutMove(x),null);
console.log('Opposite colors, timeout elimination and no-legal-move: PASS');
