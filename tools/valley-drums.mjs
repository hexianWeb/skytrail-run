// Render with node tools/valley-drums.mjs. Requires ffmpeg with libmp3lame.
// All percussion is synthesized here. No recordings, samples or external data.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const dir = fileURLToPath(new URL('../output/music/', import.meta.url));
const rate = 48000, bpm = 122, bars = 32, tick = rate * 60 / bpm / 4;
const size = Math.round(bars * 16 * tick);
const L = new Float32Array(size), R = new Float32Array(size);
const tau = 2 * Math.PI;
let seed = 20261223;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const variance = () => random() + random() - 1;
const lp = hz => 1 - Math.exp(-tau * hz / rate);

// Modal frequencies, relative gains and decay scale. The low shells have
// stronger center modes. Edge strikes excite higher membrane modes.
const skin = [
  [1, 1, 1], [1.56, .51, .69], [2.08, .38, .53], [2.3, .29, .39],
  [2.7, .17, .44], [3.49, .21, .23], [4.12, .15, .19], [5.3, .09, .13]
];
const edge = [
  [1, .39, .63], [1.53, .97, 1], [2.03, .28, .65], [2.27, .44, .43],
  [2.89, .32, .59], [3.29, .16, .32], [4.31, .11, .23], [6.29, .12, .11]
];
const stick = [[1, .86, .95], [1.6, .28, .73], [2.86, .33, .54], [3.9, .14, .42]];
// Each voice has its own shell, pitch, decay, pitch bend, hand noise and seat.
const kit = {
  bass:  [skin,  74, .097, .48, 1.2, -.035],
  floor: [skin, 103, .086, .38, 1.4, -.16],
  palm:  [skin, 141, .071, .28, 1.6,  .21],
  open:  [edge, 146, .091, .15, 1.3, -.29],
  high:  [edge, 192, .061, .19, 1.4,  .35],
  slap:  [edge, 174, .029, .24, 3.4, -.25],
  wood:  [stick,469, .022, .04, .88,  .40],
  clave: [stick,656, .015, .03, .94, -.43],
};

function add(start, pan, volume, drum) {
  const left = volume * Math.sqrt(1 - pan);
  const right = volume * Math.sqrt(1 + pan);
  let j = (Math.round(start) + size) % size;
  for (let i = 0; i < drum.length; i++) {
    L[j] += drum[i] * left;
    R[j] += drum[i] * right;
    if (++j === size) j = 0;
  }
}

function strike(start, name, strength, damp = 1, tune = 1) {
  const [modes, base, decay, bend, noise, pan] = kit[name];
  const v = strength * (1 + variance() * .10);
  const freq = base * tune * (1 + .038 * variance() + .032 * (v - .7));
  const length = decay * damp * (1 + variance() * .10);
  const drum = new Float32Array(Math.ceil(rate * 6.3 * length));
  const isWood = modes === stick;
  const slide = Math.exp(-1 / (rate * (isWood ? .003 : .011)));
  const soften = Math.exp(-1 / (rate * (isWood ? .00038 : .0011)));
  for (const [ratio, gain, ring] of modes) {
    const speed = tau * ratio * freq * (1 + variance() * .004) / rate;
    const decayFactor = Math.exp(-1 / (rate * length * ring));
    let pitch = bend * speed * (.65 + .45 * v);
    let amp = gain * (1 + variance() * .105);
    let phase = variance() * .48, attack = 1;
    for (let i = 0; i < drum.length && amp > .0006; i++) {
      drum[i] += Math.sin(phase) * amp * (1 - attack);
      phase += speed + pitch;
      pitch *= slide;
      amp *= decayFactor;
      attack *= soften;
    }
  }
  // Contact noise, a brief fingertip rebound and the softer head after-rattle.
  const lo = lp(150 + freq), mid = lp(950 + freq * 2.9), hi = lp(3850 + 900 * v);
  const body = Math.exp(-1 / (rate * .028)), snap = Math.exp(-1 / (rate * .0065));
  let a = 0, b = 0, c = 0, tail = 1, hit = 1, rebound = 0;
  const offset = Math.floor((.003 + .006 * random()) * rate);
  for (let i = 0; i < drum.length; i++) {
    const white = random() * 2 - 1;
    a += lo * (white - a);
    b += mid * (white - b);
    c += hi * (white - c);
    if (i === offset) rebound = .38;
    const brush = ((b - a) * tail * .94 + (c - b) * (hit + rebound) * .84) * noise;
    const fade = Math.min(1, i / 16, (drum.length - i) / 96);
    drum[i] = Math.tanh(drum[i] * (.86 + .35 * v) + brush) * fade;
    hit *= snap;
    rebound *= snap;
    tail *= body;
  }
  add(start + variance() * rate * .0038, pan + variance() * .06, v, drum);
}

// Hundreds of irregularly spaced grains form a single forward/back sweep.
function shake(start, strength, pan, outward) {
  const duration = (outward ? .106 : .078) * (1 + variance() * .15);
  const drum = new Float32Array(Math.ceil(duration * rate));
  for (let i = 0; i < 420; i++) {
    const t = (random() + random() + random()) / 3;
    const p = Math.floor(t * t * (drum.length - 1));
    drum[p] += variance() * (1 - t * .65);
  }
  let low = 0, top = 0, air = 0;
  const slow = lp(outward ? 2200 : 1800), fast = lp(outward ? 6500 : 5400);
  for (let i = 0; i < drum.length; i++) {
    top += fast * (drum[i] - top);
    low += slow * (drum[i] - low);
    air += fast * (top - low - air);
    drum[i] = air * Math.min(1, i / 130, (drum.length - i) / 200);
  }
  add(start - rate * .009, pan, strength, drum);
}

// Sixteenth-note grid. Alternating hands, a low ostinato and higher responses.
// Capitals carry weight, lowercase strokes are ghost notes.
const grooves = [
  ['B..f ..F. B.b. .F..', '.p.O p..s .P.o P..p', '...w ..w. ..W. ...c'],
  ['B.b. ..F. B..f ..F.', '.s.P p..o ..P. s..O', '..w. .C.. .w.. ..w.'],
  ['B..F .b.. B..f .F..', '.o.. P..o .p.P s..p', '...W ..c. ..W. .w..'],
  ['B..f ..B. b.F. B...', '.P.o .s.p .O.s .pHo', '..c. ...W ..w. ...c'],
  ['B... F.b. ...F .b..', '..O. .p.s P.o. .P.s', '.w.. ..w. .C.. ...w'],
  ['B.f. ..B. .f.. B...', '.p.O p..S .p.P .o.p', '...W ..c. .w.. ..w.'],
  ['B..F ..b. B..F ..b.', '.o.. P.sO .s.p P..o', '..w. ...c ..W. ...c'],
  ['B..b .F.. B.b. .F..', '.P.s .p.H .P.o p..s', '...c ..W. .c.. ..W.']
].map(part => part.map(line => line.replaceAll(' ', '')));
const voices = {
  B:['bass', .86], F:['floor', .71], P:['palm', .52], O:['open', .50],
  S:['slap', .47], H:['high', .39], W:['wood', .23], C:['clave', .19]
};
const score = [
  0,1,0,3, 0,2,1,3, 4,5,4,1, 2,5,7,3,
  6,2,6,5, 4,7,2,3, 0,1,7,5, 6,0,2,3
];
for (let bar = 0; bar < bars; bar++) {
  const arrangement = grooves[score[bar]];
  const response = bar % 8 >= 4;
  const fill = bar % 8 === 7;
  const lift = bar >= 24;
  const drop = bar === 8 || bar === 20;
  const energy = drop ? .89 : lift ? 1.025 : 1;
  const sway = Math.sin(bar * tau / 8);
  for (let s = 0; s < 16; s++) {
    const offset = .016 + (s % 2 ? .005 : 0) + .0018 * sway + variance() * .0025;
    const at = (bar * 16 + s) * tick + offset * rate;
    const beat = s % 4;
    const play = (letter, time = at, scale = 1, tune = 1) => {
      if (letter === '.') return;
      const key = letter.toUpperCase(), ghost = key !== letter;
      const [name, level] = voices[key];
      strike(time, name, level * energy * scale * (ghost ? .53 : 1),
        ghost ? .55 : 1, tune);
    };
    if (!(drop && s < 4)) {
      const level = (response ? [.53,.45,1,.54] : [.67,.35,.88,.44])[beat];
      shake(at, level * (lift ? .37 : .33) * (1 + variance() * .25),
        .39 * (beat % 2 ? -1 : 1) + .10 * sway, !(beat % 2));
    }
    if (fill && s >= 9) {
      const fills = ['HpoPSf.', 'oHSpoF.', 'sPOPff.', 'OhPSfF.'];
      play(fills[bar >> 3][s - 9], at, 1.04);
      if (s === 11 || s === 13) play(s === 11 ? 'h' : 'p', at - tick * .29, .93);
      if (s === 12) play('B', at, .72);
      if (s >= 10 && s < 14) play(s % 2 ? 'p' : 'o', at + tick * .49, .91, 1.02);
      continue;
    }
    play(arrangement[0][s], at, s === 0 ? 1.04 : 1);
    if (drop && s < 4) continue;
    play(arrangement[1][s], at + rate * .003);
    if (bar > 0 && !drop) play(arrangement[2][s], at - rate * .003, response ? 1.16 : .89);
    if (bar % 4 === 3 && s === 13) play('h', at - tick * .35);
    if ((response || lift) && s === 5) play('h', at, .86);
    if ((s === 10 || s === 15) && bar % 4 === 2) play(s === 10 ? 'H' : 'h', at, .88);
    if (beat === 0 && bar % 4 === 0 && s === 0) play('F', at + rate * .014, .58, .96);
    if (bar % 4 === 1 && s === 7) play('p', at - rate * .024);
    if ((s === 2 || s === 9) && !drop) play('s', at + tick * .53, .54);
    if (response && (s === 6 || s === 13)) play('p', at + tick * .47, .75, 1.14);
    if (bar % 4 === 2 && (s === 11 || s === 12)) play('o', at + tick * .5, .78, .93);
  }
}

// Render reflections with wrapped reads, so pre-roll is the actual bar 32.
const rawL = L.slice(), rawR = R.slice();
for (const [ms, gain, cross] of [
  [12.2,.080,.2], [19.8,.085,.82], [27.1,-.049,.4], [36.8,.051,.48],
  [49.3,.043,.79], [63.2,-.034,.65], [88.4,.025,.8], [117.3,.019,.4],
  [156.2,-.016,.77], [210.2,.012,.67], [273.2,.008,.21], [347.9,.005,.72]
]) {
  let l = 0, r = 0;
  const dl = Math.round(ms * rate / 1000), dr = Math.round(dl * (1 + variance() * .2));
  const damping = lp(5200 / (1 + ms / 70));
  for (let i = 0; i < size; i++) {
    const j = i < dl ? size + i - dl : i - dl;
    const k = i < dr ? size + i - dr : i - dr;
    l += damping * (rawL[j] * (1 - cross) + rawR[j] * cross - l);
    r += damping * (rawR[k] * (1 - cross) + rawL[k] * cross - r);
    L[i] += l * gain * 1.62;
    R[i] += r * gain * 1.62;
  }
}

// Filter rumble, soften transients and glue the pair with a stereo-linked
// envelope. Warm up all filter states on the preceding second of audio.
const sub = lp(32), warm = lp(200), attack = lp(42), release = lp(1.55);
let leftDC = 0, rightDC = 0, leftBass = 0, rightBass = 0, envelope = 0;
const mix = new Float32Array(size * 2);
for (let i = -rate; i < size; i++) {
  const j = i < 0 ? i + size : i;
  leftDC += sub * (L[j] - leftDC);
  rightDC += sub * (R[j] - rightDC);
  leftBass += warm * (L[j] - leftBass);
  rightBass += warm * (R[j] - rightBass);
  const l = L[j] - .86 * leftDC - .14 * leftBass;
  const r = R[j] - .86 * rightDC - .14 * rightBass;
  const peak = Math.max(Math.abs(l), Math.abs(r));
  envelope += (peak > envelope ? attack : release) * (peak - envelope);
  const gain = .95 * Math.pow(1 + 4 * envelope * envelope, -.29);
  if (i >= 0) {
    // Taper residual room tone for 3 ms inside the rest before the first hit.
    const seam = Math.min(i, size - 1 - i, .003 * rate) / (.003 * rate);
    const taper = .5 - .5 * Math.cos(Math.PI * seam);
    mix[i * 2] = Math.tanh(l * gain) * taper;
    mix[i * 2 + 1] = Math.tanh(r * gain) * taper;
  }
}

// R128 measurement and gapless MP3 encoding. Keep the WAV at the original
// sample rate and account for the exact number of frames, including rounding.
mkdirSync(dir, { recursive: true });
const wav = dir + 'valley.wav', mp3 = dir + 'valley.mp3';
const pcm = ['-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', 'pipe:0'];
function ffmpeg(args, input) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args],
    { input, maxBuffer: 40 * 1024 * 1024, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status) throw Error(result.stderr.toString());
  return result;
}
function loudness(args, input) {
  const {stderr} = ffmpeg([...args, '-af', 'ebur128=framelog=verbose', '-f', 'null', '-'], input);
  return Number(stderr.toString().match(/I:\s*(-?[\d.]+) LUFS/)[1]);
}
const original = loudness(pcm, mix);
const scale = 10 ** ((-16 - original) / 20);
for (let i = 0; i < mix.length; i++) {
  const value = mix[i] * scale;
  mix[i] = Math.abs(value) < .72 ? value :
    Math.sign(value) * (.72 + .105 * Math.tanh((Math.abs(value) - .72) / .105));
}
ffmpeg([...pcm, '-c:a', 'pcm_s16le', wav], mix);
ffmpeg(['-i', wav, '-c:a', 'libmp3lame', '-b:a', '112k', '-write_xing', '1', mp3]);

for (const path of [wav, mp3]) {
  const {stdout} = ffmpeg(['-xerror', '-i', path, '-f','f32le','pipe:1']);
  const decoded = new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length / 4);
  if (decoded.length !== size * 2) throw Error('Wrong decoded duration for ' + path);
  let peak = 0, discontinuity = 0;
  for (let i = 0; i < decoded.length; i++) peak = Math.max(peak, Math.abs(decoded[i]));
  for (let ch = 0; ch < 2; ch++) {
    discontinuity = Math.max(discontinuity, Math.abs(decoded[ch] - decoded[decoded.length - 2 + ch]));
  }
  const lufs = loudness(['-i', path]);
  console.log(path, { frames: size, seconds: size / rate, lufs, peak,
    seamDB: 20 * Math.log10(discontinuity) });
  if (peak >= 1 || discontinuity > .01 || Math.abs(lufs + 16) > 1)
    throw Error('Check mastering or seam for ' + path);
}
