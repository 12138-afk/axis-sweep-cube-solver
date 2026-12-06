import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Cube, FACES, moveName} from './cube.mjs';
import {initTables, solve} from './twophase.mjs';

type Vec = readonly [number, number, number];
const n: Vec[] = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const r: Vec[] = [[1,0,0],[0,0,-1],[1,0,0],[1,0,0],[0,0,1],[-1,0,0]];
const d: Vec[] = [[0,0,1],[0,-1,0],[0,-1,0],[0,0,-1],[0,-1,0],[0,-1,0]];
const dot = (a: Vec, b: Vec) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
type Rotation = { face: number[]; inv: number[]; dest: number[]; };
function makeRotation(f: (v: Vec) => Vec): Rotation {
  const face = n.map(v => n.findIndex(w => dot(w,f(v)) === 1));
  const inv = face.map((_,i) => face.indexOf(i));
  const dest = Array.from({length:54}, (_,i) => {
    const j = Math.floor(i/9), col=i%3-1, row=Math.floor(i%9/3)-1;
    const p = f(n[j].map((v,a) => v+col*r[j][a]+row*d[j][a]) as unknown as Vec);
    const u=face[j];
    return 9*u + 3*(1+dot(p,d[u])) + 1+dot(p,r[u]);
  });
  return {face,inv,dest};
}
const rotations = [
  makeRotation(v => v),
  makeRotation(([x,y,z]) => [z,x,y]),
  makeRotation(([x,y,z]) => [y,z,x]),
  makeRotation(([x,y,z]) => [x,-y,-z]),
  makeRotation(([x,y,z]) => [z,-x,-y]),
  makeRotation(([x,y,z]) => [y,-z,-x]),
];
function rotated(s: string, rotation: Rotation): string {
  const a = new Array<string>(54);
  for (let i=0;i<54;i++) a[rotation.dest[i]] = FACES[rotation.face[FACES.indexOf(s[i])]];
  return a.join('');
}
function inverse(c: Cube): Cube {
  const a = new Cube();
  for (let i=0;i<8;i++) { const j=c.cp[i]; a.cp[j]=i; a.co[j]=(3-c.co[i])%3; }
  for (let i=0;i<12;i++) { const j=c.ep[i]; a.ep[j]=i; a.eo[j]=c.eo[i]; }
  return a;
}
const undo = (m: number) => m + 2 - 2*(m%3);
function find(s: string): number[] {
  const c=Cube.fromFacelets(s);
  if (!c) throw new Error('Invalid cube');
  if (c.isSolved()) return [];
  const base=solve(c,{maxLength:22,first:true,nodes:1_500_000}).moves;
  let best=base && c.clone().apply(base).isSolved() ? base : null;
  for (const [i, rotation] of rotations.entries()) {
    for (const reverse of [false,true]) {
      const t=Cube.fromFacelets(rotated(s,rotation));
      if (!t) throw new Error('Rotation did not preserve cubies');
      const m = solve(reverse ? inverse(t) : t,
        {maxLength:best ? best.length-1 : 22, nodes:i<3 ? 1_290_000 : 630_000}).moves;
      if (!m) continue;
      const unrotated=m.map((x: number) => 3*rotation.inv[Math.floor(x/3)]+x%3);
      const moves=reverse ? unrotated.reverse().map(undo) : unrotated;
      if ((!best || moves.length < best.length) && c.clone().apply(moves).isSolved()) best=moves;
    }
  }
  if (!best) throw new Error('No solution within the deterministic search budget');
  return best;
}
const input=process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output=process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(input,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^i\d{3}$/.test(e.name)).map(e=>e.name).sort()) {
  const solution=find(readFileSync(join(input,id,'cube.txt'),'utf8').trim()).map(moveName).join(' ');
  mkdirSync(join(output,id),{recursive:true});
  writeFileSync(join(output,id,'solution.txt'),solution+'\n');
}
