export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const SARGAM_NAMES = ['Sa', 'Re♭', 'Re', 'Ga♭', 'Ga', 'Ma', 'Ma♯', 'Pa', 'Dha♭', 'Dha', 'Ni♭', 'Ni'];
export const SARGAM_HINDI = ['सा', 'रे♭', 'रे', 'ग♭', 'ग', 'म', 'म♯', 'प', 'ध♭', 'ध', 'नि♭', 'नि'];
export const BLACK_KEY_INDICES = [1, 3, 6, 8, 10]; // C#, D#, F#, G#, A#
export const WHITE_KEY_INDICES = [0, 2, 4, 5, 7, 9, 11]; // C, D, E, F, G, A, B

// ============================================================
// CONTINUOUS FULL 3-OCTAVE KEYBOARD MAPPING (37 Keys Total)
// Middle Octave (Madhya): 100% UNCHANGED (Home row A-J + W,E,T,Y,U)
// Lower Octave (Mandra): Bottom row Z-M + Numbers 1-5 (and Q)
// High Octave (Taar): Upper Home row K-' + Numbers 6-= (and [ ] \ , . /)
// Coupler Toggle: ` (Backtick)   Start/Stop: Space
// ============================================================
export const KEY_MAP = {
    // ---- MANDRA SAPTAK (Lower Octave 3) ----
    // White keys (Bottom Row: Z X C V B N M)
    'z': -12, // Mandra Sa   (C3)
    'x': -10, // Mandra Re   (D3)
    'c': -8,  // Mandra Ga   (E3)
    'v': -7,  // Mandra Ma   (F3)
    'b': -5,  // Mandra Pa   (G3)
    'n': -3,  // Mandra Dha  (A3)
    'm': -1,  // Mandra Ni   (B3)

    // Black keys (Number Row 1-5 & Q)
    'q': -11, // Mandra Re♭  (C#3)
    '1': -11, // Mandra Re♭  (C#3) (alias)
    '2': -9,  // Mandra Ga♭  (D#3)
    '3': -6,  // Mandra Ma♯  (F#3)
    '4': -4,  // Mandra Dha♭ (G#3)
    '5': -2,  // Mandra Ni♭  (A#3)

    // ---- MADHYA SAPTAK (Middle Octave 4) — 100% UNCHANGED ----
    // White keys (Home Row)
    'a': 0,   // Sa      (C4)
    's': 2,   // Re      (D4)
    'd': 4,   // Ga      (E4)
    'f': 5,   // Ma      (F4)
    'g': 7,   // Pa      (G4)
    'h': 9,   // Dha     (A4)
    'j': 11,  // Ni      (B4)

    // Black keys (Upper Row)
    'w': 1,   // Re♭     (C#4)
    'e': 3,   // Ga♭     (D#4)
    't': 6,   // Ma♯     (F#4)
    'y': 8,   // Dha♭    (G#4)
    'u': 10,  // Ni♭     (A#4)

    // ---- TAAR SAPTAK (High Octave 5 & C6) ----
    // Existing High Notes — 100% UNCHANGED
    'k': 12,  // Taar Sa  (C5)
    'o': 13,  // Taar Re♭ (C#5)
    'l': 14,  // Taar Re  (D5)
    'p': 15,  // Taar Ga♭ (D#5)
    ';': 16,  // Taar Ga  (E5)
    "'": 17,  // Taar Ma  (F5)

    // Upper High Notes (Number Row 6-= and Punctuation [ ] \ , . /)
    '6': 18,  // Taar Ma♯ (F#5)
    '[': 18,  // Taar Ma♯ (F#5) (alias)

    '7': 19,  // Taar Pa  (G5)
    ',': 19,  // Taar Pa  (G5) (alias)

    '8': 20,  // Taar Dha♭(G#5)
    ']': 20,  // Taar Dha♭(G#5) (alias)

    '9': 21,  // Taar Dha (A5)
    '.': 21,  // Taar Dha (A5) (alias)

    '0': 22,  // Taar Ni♭ (A#5)

    '-': 23,  // Taar Ni  (B5)
    '/': 23,  // Taar Ni  (B5) (alias)

    '=': 24,  // Ati-Taar Sa (C6)
    '\\': 24, // Ati-Taar Sa (C6) (alias)
};

// Maps note-index-offset (-12 to 24) → computer keyboard shortcut label
export const KEY_LABELS_MAP = {
    // Mandra Saptak (Octave 3)
    [-12]: 'Z',  // C3 (Mandra Sa)
    [-11]: '1',  // C#3 (Mandra Re♭)
    [-10]: 'X',  // D3 (Mandra Re)
    [-9]:  '2',  // D#3 (Mandra Ga♭)
    [-8]:  'C',  // E3 (Mandra Ga)
    [-7]:  'V',  // F3 (Mandra Ma)
    [-6]:  '3',  // F#3 (Mandra Ma♯)
    [-5]:  'B',  // G3 (Mandra Pa)
    [-4]:  '4',  // G#3 (Mandra Dha♭)
    [-3]:  'N',  // A3 (Mandra Dha)
    [-2]:  '5',  // A#3 (Mandra Ni♭)
    [-1]:  'M',  // B3 (Mandra Ni)

    // Madhya Saptak (Octave 4) — 100% UNCHANGED!
    0:  'A',  // C4 (Sa)
    1:  'W',  // C#4 (Re♭)
    2:  'S',  // D4 (Re)
    3:  'E',  // D#4 (Ga♭)
    4:  'D',  // E4 (Ga)
    5:  'F',  // F4 (Ma)
    6:  'T',  // F#4 (Ma♯)
    7:  'G',  // G4 (Pa)
    8:  'Y',  // G#4 (Dha♭)
    9:  'H',  // A4 (Dha)
    10: 'U',  // A#4 (Ni♭)
    11: 'J',  // B4 (Ni)

    // Taar Saptak (Octave 5 & C6) — 100% UNCHANGED for 12-17!
    12: 'K',  // C5 (Taar Sa)
    13: 'O',  // C#5 (Taar Re♭)
    14: 'L',  // D5 (Taar Re)
    15: 'P',  // D#5 (Taar Ga♭)
    16: ';',  // E5 (Taar Ga)
    17: "'",  // F5 (Taar Ma)

    // Upper Taar Saptak
    18: '6',  // F#5 (Taar Ma♯)
    19: '7',  // G5 (Taar Pa)
    20: '8',  // G#5 (Taar Dha♭)
    21: '9',  // A5 (Taar Dha)
    22: '0',  // A#5 (Taar Ni♭)
    23: '-',  // B5 (Taar Ni)
    24: '=',  // C6 (Ati-Taar Sa)
};

// Raag Note Indexes relative to Sa (0 = Sa, 1 = Re♭, 2 = Re, etc.)
export const RAAG_NOTES = {
    'none': null,
    'yaman': [0, 2, 4, 6, 7, 9, 11],       // Teevra Ma
    'bhairav': [0, 1, 4, 5, 7, 8, 11],     // Komal Re, Komal Dha
    'kafi': [0, 2, 3, 5, 7, 9, 10],        // Komal Ga, Komal Ni
    'bhupali': [0, 2, 4, 7, 9],            // Pentatonic Sa Re Ga Pa Dha
    'bilaval': [0, 2, 4, 5, 7, 9, 11],     // All Shuddha
    'malkauns': [0, 3, 5, 8, 10],          // Pentatonic Sa Komal Ga Ma Komal Dha Komal Ni
    'darbari': [0, 2, 3, 5, 7, 8, 10],     // Komal Ga, Komal Dha, Komal Ni
    'bageshri': [0, 2, 3, 5, 7, 9, 10],    // Komal Ga, Komal Ni
    'khamaj': [0, 2, 4, 5, 7, 9, 10, 11]   // Komal Ni + Shuddha Ni
};

export const freq=(n,tuning=440)=>tuning*2**((n-69)/12)
export const midi=(hz,tuning=440)=>69+12*Math.log2(hz/tuning)
export const pc=n=>((n%12)+12)%12
export const name=n=>NOTE_NAMES[pc(n)]+(Math.floor(n/12)-1)
export const fold=n=> n<48?48+pc(n):n>84?84-pc(-n):n
export function ornament(notes,curve){
 const d=curve.slice(-65)
 if(d.length>10){
   const span=Math.max(...d)-Math.min(...d)
   let turns=0,dir=0,anchor=d[0]
   for(const v of d)if(Math.abs(v-anchor)>.22){
     const s=Math.sign(v-anchor)
     if(dir&&s!==dir)turns++
     anchor=v;dir=s
   }
   if(turns>=3)return span>1.25?'Gamak':'Vibrato'
   if(span>1.1&&turns===0)return 'Meend'
 }
 if(notes.slice(-3).length===3&&notes.slice(-3).every(x=>x.d<.135))return 'Murki'
 if(notes.at(-1)?.d<.095)return 'Kan swar'
 const a=notes.slice(-6).map(x=>x.n)
 if(a.length===6&&a[2]-a[1]===a[5]-a[4]&&a[1]-a[0]===a[4]-a[3])return 'Alankar'
 return ''
}
export const pakad={yaman:[11,2,4,2,0],bhupali:[4,2,0,9,0],bhairav:[4,5,1,0],kafi:[3,2,0],malkauns:[3,5,8,5,3,0]}
export function contour(notes,sa,raag){
 const tail=notes.slice(-8).map(x=>x.n)
 const p=pakad[raag]
 if(p&&p.every((v,i)=>pc(tail.at(i-p.length)-sa)===v))return 'Pakad'
 const a=tail.slice(-3)
 if(a.length!==3||!a.every(n=>RAAG_NOTES[raag]?.includes(pc(n-sa))))return ''
 return a[0]<a[1]&&a[1]<a[2]?'Aaroh':a[0]>a[1]&&a[1]>a[2]?'Avroh':''
}
