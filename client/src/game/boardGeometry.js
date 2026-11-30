// Coordinates follow the server's red, blue, green, yellow turn order.
export const COLORS = ['red','blue','green','yellow'];
const rotate = ([r,c]) => [c,14-r];
const rotated = (p,n) => { for(let i=0;i<n;i++) p=rotate(p); return p; };
const quarter = [[6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8]];
export const PATH = COLORS.flatMap((_,i)=>quarter.map(p=>rotated(p,i)));
export const HOME = Object.fromEntries(COLORS.map((color,i)=>[color,Array.from({length:6},(_,j)=>rotated([7,j+1],i))]));
export const BASE = Object.fromEntries(COLORS.map((color,i)=>[color,rotated([2.5,2.5],i)]));
export const SAFE = new Set([0,8,13,21,26,34,39,47]);
