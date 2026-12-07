/* Dados (demo): saldo propio de la demo, independiente de la cuenta. */
/* ===== Configuración ===== */
const CONFIG = { startBalance: 10000, minBet: 100, maxBet: 5000, houseEdge: 0.05, rollMs: 1500, historyMax: 10 };
const fmt = n => n.toLocaleString('es-ES');

/* ===== Estado ===== */
const state = { balance: CONFIG.startBalance, mode: 'parity', choice: null, rolling: false, history: [] };
const $ = id => document.getElementById(id);

/* ===== Probabilidades y premios ===== */
// Combinaciones favorables (de 36) para cada suma
const ways = s => 6 - Math.abs(s - 7);
function probability(mode, choice) {
  if (mode === 'parity') return 18 / 36;           // 50 %
  if (mode === 'sum')    return ways(choice) / 36;
  if (mode === 'double') return 1 / 36;            // 2,78 %
}
// G = A × ((1 − H) / P − 1) redondeado hacia abajo; T = A + G
function payout(A, P) {
  const G = Math.floor(A * ((1 - CONFIG.houseEdge) / P - 1) + 1e-9); // 1e-9 evita errores de coma flotante
  return { G, T: A + G };
}
// Aleatorio sin sesgo: crypto + rechazo de valores sobrantes
function rollDie() {
  const buf = new Uint32Array(1), limit = Math.floor(0xFFFFFFFF / 6) * 6;
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return (buf[0] % 6) + 1;
}
const isWin = (d1, d2) => {
  const sum = d1 + d2;
  if (state.mode === 'parity') return (sum % 2 === 0) === (state.choice === 'par');
  if (state.mode === 'sum') return sum === state.choice;
  return d1 === d2 && d1 === state.choice;
};
const choiceLabel = () => ({
  parity: state.choice === 'par' ? 'Par' : 'Impar',
  sum: 'Suma ' + state.choice,
  double: 'Doble ' + state.choice + '-' + state.choice })[state.mode];

/* ===== Dados 3D ===== */
const PIPS = { 1:[4], 2:[0,8], 3:[0,4,8], 4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8] };
// Rotación que deja visible cada cara al frente
const ROT = { 1:[0,0], 6:[0,180], 3:[0,-90], 4:[0,90], 2:[-90,0], 5:[90,0] };
const spins = [0, 0];
function buildDie(el) {
  for (let v = 1; v <= 6; v++) {
    const f = document.createElement('div'); f.className = 'face f' + v;
    for (let c = 0; c < 9; c++) { const cell = document.createElement('div'); if (PIPS[v].includes(c)) cell.className = 'pip'; f.appendChild(cell); }
    el.appendChild(f);
  }
}
function showDie(i, value, animate) {
  const el = $('die' + (i + 1)), [x, y] = ROT[value];
  if (animate) spins[i] += 720 + i * 360;  // vueltas extra (siempre crece, nunca retrocede)
  el.style.transition = animate ? '' : 'none';
  el.style.transform = `rotateX(${x - spins[i]}deg) rotateY(${y + spins[i]}deg)`;
}

/* ===== Interfaz ===== */
function setLocked(lock) {
  document.querySelectorAll('.panel-apuesta button, .panel-apuesta input').forEach(e => e.disabled = lock);
  if (!lock) updateInfo();
}
function renderOptions() {
  const box = $('options'); box.innerHTML = '';
  let items;
  if (state.mode === 'parity') items = [['par','PAR','6 / 12 sumas'], ['impar','IMPAR','5 / 11 sumas']].map(([v,t]) => ({v,t,big:true}));
  else if (state.mode === 'sum') items = Array.from({length:11}, (_, i) => ({ v:i+2, t:String(i+2), s:(ways(i+2)/36*100).toFixed(1).replace('.',',')+'%' }));
  else items = Array.from({length:6}, (_, i) => ({ v:i+1, t:`${i+1}-${i+1}` }));
  items.forEach(o => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'opt' + (o.big ? ' big' : '') + (state.choice === o.v ? ' sel' : '');
    b.innerHTML = o.t + (o.s ? `<small>${o.s}</small>` : '');
    b.onclick = () => { state.choice = o.v; renderOptions(); updateInfo(); };
    box.appendChild(b);
  });
}
function readBet() { return Math.floor(Number($('betInput').value)); }
function validate() {
  const A = readBet();
  if (state.choice === null) return 'Selecciona una predicción.';
  if (!Number.isFinite(A) || A < CONFIG.minBet) return `La apuesta mínima es ${fmt(CONFIG.minBet)}.`;
  if (A > CONFIG.maxBet) return `La apuesta máxima es ${fmt(CONFIG.maxBet)}.`;
  if (A > state.balance) return 'Saldo insuficiente.';
  return '';
}
function updateInfo() {
  const A = readBet(), err = validate();
  $('error').textContent = state.choice === null ? '' : err;
  $('rollBtn').disabled = !!err || state.rolling;
  if (state.choice === null || !(A > 0)) { ['iBet','iProb','iGain','iTotal'].forEach(i => $(i).textContent = '—'); return; }
  const P = probability(state.mode, state.choice), { G, T } = payout(A, P);
  $('iBet').textContent = fmt(A);
  $('iProb').textContent = (P * 100).toFixed(2).replace('.', ',') + '%';
  $('iGain').textContent = '+' + fmt(G);
  $('iTotal').textContent = fmt(T);
}
function setBalance(n, cls) {
  state.balance = n; const el = $('balance'); el.textContent = fmt(n);
  // El saldo siempre se mantiene en color dorado (sin cambios de color)
}
function renderHistory() {
  const body = $('historyBody');
  if (!state.history.length) return;
  body.innerHTML = state.history.map(h => `<tr><td>${h.d1} + ${h.d2} = ${h.d1 + h.d2}</td><td>${h.pred}</td><td>${fmt(h.bet)}</td>
    <td class="${h.net >= 0 ? 'w' : 'l'}">${h.net >= 0 ? '+' : ''}${fmt(h.net)}</td></tr>`).join('');
}

/* ===== Lanzamiento ===== */
function roll() {
  const err = validate(); if (err || state.rolling) { $('error').textContent = err; return; }
  const A = readBet(), P = probability(state.mode, state.choice), { G, T } = payout(A, P);
  const pred = choiceLabel();
  state.rolling = true; setLocked(true);
  setBalance(state.balance - A, 'down');                     // se descuenta al confirmar
  $('message').className = 'resultado-msg'; $('message').textContent = 'Los dados ruedan…'; $('detail').textContent = pred + ' · apuesta ' + fmt(A);

  const d1 = rollDie(), d2 = rollDie();                      // resultado decidido por el RNG
  [1, 2].forEach(n => { const w = $('wrap' + n); w.classList.remove('toss'); void w.offsetWidth; w.classList.add('toss'); });
  showDie(0, d1, true); showDie(1, d2, true);

  setTimeout(() => {
    const won = isWin(d1, d2);
    if (won) setBalance(state.balance + T, 'up');            // apuesta original + ganancia
    state.history.unshift({ d1, d2, pred, bet: A, net: won ? G : -A });
    state.history = state.history.slice(0, CONFIG.historyMax);
    $('detail').textContent = `Dado 1: ${d1} · Dado 2: ${d2} · Suma: ${d1 + d2}`;
    $('message').className = 'resultado-msg ' + (won ? 'win' : 'lose');
    $('message').textContent = won ? `¡Ganaste ${fmt(G)} créditos!` : `Perdiste ${fmt(A)} créditos`;
    renderHistory();
    state.rolling = false; setLocked(false);
    const broke = state.balance < CONFIG.minBet;
    $('resetBtn').hidden = !broke; if (broke) { $('rollBtn').disabled = true; $('error').textContent = 'Saldo por debajo de la apuesta mínima.'; }
  }, CONFIG.rollMs + 100);
}

/* ===== Eventos e inicio ===== */
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => { const on = x === t; x.classList.toggle('btn-dorado', on); x.classList.toggle('btn-outline-dorado', !on); });
  state.mode = t.dataset.mode; state.choice = null; renderOptions(); updateInfo();
});
document.querySelectorAll('[data-chip]').forEach(c => c.onclick = () => {
  const v = c.dataset.chip; $('betInput').value = v === 'max' ? Math.min(CONFIG.maxBet, state.balance) : v; updateInfo();
});
$('betInput').addEventListener('input', updateInfo);
$('rollBtn').onclick = roll;
$('resetBtn').onclick = () => { setBalance(CONFIG.startBalance); state.history = []; $('historyBody').innerHTML = '<tr class="vacio"><td colspan="4">Aún no hay lanzamientos</td></tr>'; $('resetBtn').hidden = true; $('error').textContent = ''; updateInfo(); };

buildDie($('die1')); buildDie($('die2'));
showDie(0, 6, false); showDie(1, 3, false);   // caras iniciales
renderOptions(); updateInfo();
