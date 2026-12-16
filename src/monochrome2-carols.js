/** Traditional public-domain carols for the waiting-room music box. Durations are in beats of `unit` seconds. */
const SEMITONE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export function noteFreq(name){
 const m=/^([A-G])(#|b)?(\d)$/.exec(name);if(!m)return null;
 const n=SEMITONE[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0)+(Number(m[3])+1)*12;
 return 440*2**((n-69)/12);
}
const song=text=>text.trim().split(/\s+/).map(token=>{const [note,beats]=token.split(':');return [note,Number(beats)];});
export const CAROLS=Object.freeze([
 {name:'Jingle Bells',unit:.4,notes:song(`
  E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4
  F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2`)},
 {name:'We Wish You a Merry Christmas',unit:.4,notes:song(`
  D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1
  B4:1 B4:.5 C5:.5 B4:.5 A4:.5 G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:3`)},
 {name:'Silent Night',unit:.6,notes:song(`
  G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3
  A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
  D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:2 G4:1 E4:1.5 G4:.5 F4:1 D4:3 C4:3`)}
]);
