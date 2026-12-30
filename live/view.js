// Draws the state sent by scripts/fly_live.jl and sends back commands. No physics here.
import * as T from './three.js';
import {createScene} from './scene.js';
const $ = id => document.getElementById(id), canvas = $('space');
const MODES = ['Stop spinning', 'Turn to target', 'Settle', 'On target', 'Safe'];
const note = text => { $('note').textContent = text; };
async function send(path) {
  try { const r = await fetch(path, {method: 'POST'}); if (!r.ok) note('The simulation refused that: ' + await r.text()); }
  catch { note('The simulation is not running. Start scripts/fly_live.jl again.'); }
}

// ---- the picture: built when the simulation has described its thrusters
let view = null, orbit = null;
const jetButtons = [], land = fetch('land.json').then(r => r.json()).catch(() => []);
async function build({mounts, directions}) {
  if (jetButtons.length) return;
  mounts.forEach((_, j) => {
    const b = document.createElement('button'); b.innerHTML = `${j + 1}<i></i>`; b.setAttribute('aria-label', `Break thruster ${j + 1}`); b.setAttribute('aria-pressed', 'false');
    b.onclick = () => { note(state?.broken[j] ? `Thruster ${j + 1} repaired` : `Thruster ${j + 1} is dead. The software sees only that the craft does not turn as it should.`); send(`jet?j=${j + 1}`); };
    $('jets').append(b); jetButtons.push(b);
  });
  const made = createScene(T, canvas, {land: await land, mounts, directions});
  orbit = new T.OrbitControls(made.camera, canvas);
  orbit.enablePan = false; orbit.minDistance = 2.5; orbit.maxDistance = 25; orbit.enableDamping = true;
  view = made;
}

// ---- state from the simulation
let state = null, before = null, arrived = 0, gap = 100, history = [];
const clockText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const events = new EventSource('events');
events.addEventListener('setup', e => {
  build(JSON.parse(e.data));
  $('who').textContent = 'Flown by C code generated from the Dyad model';
});
events.onerror = () => note('Lost contact with the simulation. Start it again; this page reconnects by itself.');
events.onmessage = e => {
  const s = JSON.parse(e.data), at = performance.now();
  if (state && s.t < state.t) { history = []; state = null; }
  if (!state && $('note').textContent.startsWith('Lost')) note('Connected');
  if (state && s.mode !== state.mode) {
    const why = {1: s.rate > 5 ? 'Spinning too fast: stopping first' : 'New target: stopping first', 2: 'Turning to the target', 3: 'Close to the target: settling', 4: `On target, ${clockText(s.t)} after release`, 5: 'No star tracker for 5 s: holding still until it returns'}[s.mode];
    note(why);
  }
  gap = Math.min(300, 0.8 * gap + 0.2 * (at - arrived || 100)); before = state || s; state = s; arrived = at;
  history.push([s.t, s.error, s.rate]); while (history[0][0] < s.t - 120) history.shift();
};
const digits = x => x < 0.1 ? x.toFixed(4) : x < 10 ? x.toFixed(2) : x.toFixed(1);
function chart(id, k) {
  const c = $(id), d = devicePixelRatio, w = c.width = c.clientWidth * d, h = c.height = c.clientHeight * d, g = c.getContext('2d');
  const end = state.t, top = Math.max(k === 1 ? 10 : 2, ...history.map(p => p[k])) * 1.1;
  g.strokeStyle = '#2a3750'; g.beginPath(); g.moveTo(0, h - d); g.lineTo(w, h - d); g.stroke();
  g.strokeStyle = '#5aa9ff'; g.lineWidth = 2 * d; g.lineJoin = 'round'; g.beginPath();
  history.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](w * (1 - (end - p[0]) / 120), (h - 2 * d) * (1 - p[k] / top) + d)); g.stroke();
}
function readout() {
  if (!state) return;
  $('clock').textContent = clockText(state.t);
  [...$('modes').children].forEach((li, i) => { li.classList.toggle('on', i + 1 === state.mode); if (i + 1 === state.mode) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  $('error').textContent = digits(state.error) + '°'; $('rate').textContent = digits(state.rate) + '°/s'; $('knowledge').textContent = digits(state.knowledge) + '°';
  $('propellant').textContent = state.propellant.toFixed(2) + ' g'; $('tracker').textContent = state.tracker ? 'sees stars' : 'blind'; $('tracker').style.color = state.tracker ? '' : 'var(--amber)';
  chart('c1', 1); chart('c2', 2);
  jetButtons.forEach((b, j) => { b.setAttribute('aria-pressed', !!state.broken[j]); b.lastChild.style.width = 100 * state.jets[j] + '%'; });
  [...$('speeds').children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.x === state.speed && !paused));
}
setInterval(readout, 100);

// ---- controls
let paused = false;
for (const [x, label] of [[0, 'Pause'], [1, '1×'], [5, '5×'], [20, '20×']]) {
  const b = document.createElement('button'); b.textContent = label; b.dataset.x = x; $('speeds').append(b);
  b.onclick = () => { paused = x === 0; send(`speed?x=${x}`); [...$('speeds').children].forEach(o => o.setAttribute('aria-pressed', o === b)); };
}
const point = (d, text) => { note(text); send(`point?x=${d[0]}&y=${d[1]}&z=${d[2]}`); };
$('earth').onclick = () => state && point(state.position.map(x => -x), 'Command sent: point at Earth');
$('sun').onclick = () => state && point(state.sun, 'Command sent: point at the Sun');
$('bump').onclick = () => { note('Hit: 6°/s added to its turn rate'); send('bump'); };
$('blind').onclick = () => { note('Star tracker blinded for 20 s. The gyro carries on alone.'); send('blind'); };
$('restart').onclick = () => { note('Released again, tumbling'); send('restart'); };
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || !state || !view || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = canvas.getBoundingClientRect(), ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), view.camera);
  point(ray.ray.direction.toArray(), 'Command sent: point there');
});

// ---- draw
const quat = q => new T.Quaternion(...q);
let size = '';
function draw(now) {
  requestAnimationFrame(draw);
  if (!view) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio, 2);
  if (size !== (size = `${w} ${h} ${d}`)) view.resize(w, h, d);
  orbit.update();
  if (state) view.draw({...state, q: quat(before.q).slerp(quat(state.q), Math.min(1, (now - arrived) / gap)).toArray(),   // smooth between cycles
    flicker: state.jets.map(() => 0.9 + 0.2 * Math.random())});
}
requestAnimationFrame(draw);
