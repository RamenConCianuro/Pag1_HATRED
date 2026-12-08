const CONFIG = { minBet: 100, maxBet: 5000, houseEdge: 0.05, rollMs: 2550, historyMax: 10 };
const fmt = n => n.toLocaleString('es-ES');

/* ===== Estado ===== */
const state = { balance: 0, bloqueo: "", mode: 'parity', choice: null, rolling: false, history: [] };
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
function buildDie(el) {
  for (let v = 1; v <= 6; v++) {
    const f = document.createElement('div'); f.className = 'face f' + v;
    for (let c = 0; c < 9; c++) { const cell = document.createElement('div'); if (PIPS[v].includes(c)) cell.className = 'pip'; f.appendChild(cell); }
    el.appendChild(f);
  }
}
function showDie(i, value, animate) {
  const el = $('die' + (i + 1)), [x, y] = ROT[value];
  const cara = (a,b) => `rotateX(${a}deg) rotateY(${b}deg)`;
  const destino = cara(x,y);
  const origen = el.style.transform || destino;
  el.style.transform = destino;
  if (!animate) return;
  const envoltura = el.parentElement;
  const timing = {duration:CONFIG.rollMs,delay:i * 120,fill:'backwards'};
  const lado = i ? 1 : -1;
  const vuelo = envoltura.animate(Mesa.suave() ? [{opacity:.65},{opacity:1}] : [
    {transform:`translate(${lado * 35}px,-74px) scale(.84)`,easing:'ease-in'},
    {transform:`translate(${lado * 9}px,14px)`,offset:.33,easing:'ease-out'},
    {transform:'translateY(-30px)',offset:.51,easing:'ease-in'},
    {transform:'translateY(9px)',offset:.69,easing:'ease-out'},
    {transform:'translateY(-9px)',offset:.81},
    {transform:'none'}
  ],timing);
  const giro = el.animate([
    {transform:origen},
    {transform:cara(x-430,y+lado*300),offset:.33},
    {transform:cara(x-210,y+lado*140),offset:.69},
    {transform:cara(x-20,y+lado*12),offset:.9},
    {transform:destino}
  ],timing);
  return Promise.all([vuelo.finished,giro.finished]);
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
function readBet() { return $('betInput').valueAsNumber; }
function validate() {
  const A = readBet();
  if (state.bloqueo) return state.bloqueo;
  if (state.choice === null) return 'Selecciona una predicción.';
  if (!Number.isInteger(A) || A < CONFIG.minBet) return `La apuesta mínima es ${fmt(CONFIG.minBet)}.`;
  if (A > CONFIG.maxBet) return `La apuesta máxima es ${fmt(CONFIG.maxBet)}.`;
  if (modoUsuario && A > state.balance) return 'Saldo insuficiente.';
  return '';
}
function updateInfo() {
  const A = readBet(), err = validate();
  $('error').textContent = state.bloqueo || (state.choice === null ? '' : err);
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
    <td class="${h.won ? 'w' : 'l'}">${!modoUsuario && !h.won ? 'Derrota · 0 puntos' : (h.net > 0 ? '+' : '') + fmt(h.net)}</td></tr>`).join('');
}

/* ===== Lanzamiento ===== */
async function roll() {
  const err = validate();
  if (err || state.rolling) return;
  const apuesta = readBet(), pred = choiceLabel();
  state.rolling = true;
  setLocked(true);
  $('message').className = 'resultado-msg';
  $('message').textContent = 'Lanzando…';
  $('detail').textContent = pred;
  try {
    if (modoUsuario) await operarDados({apuesta,modo:state.mode,prediccion:state.choice});
    else await presentarDados(null,apuesta,pred);
  } catch (error) {
    $('message').textContent = error.message;

  } finally {
    state.rolling = false;
    setLocked(Boolean(state.bloqueo));
  }
}

async function presentarDados(respuesta,apuesta,pred,animar=true,operacion=null) {
    const [d1,d2] = respuesta ? respuesta.dados : [rollDie(), rollDie()];
    const ms = CONFIG.rollMs;
    const lanzamiento = Promise.all([showDie(0,d1,animar),showDie(1,d2,animar)]);
    if (animar) for (const golpe of [.33,.69,.91]) setTimeout(() => Mesa.tocar('dado'), golpe * ms);
    await lanzamiento;
    const won = respuesta ? respuesta.resultado === "ganar" : isWin(d1,d2);
    const ganancia = respuesta ? respuesta.pagoAcreditado - apuesta : (won ? payout(apuesta,probability(state.mode,state.choice)).G : 0);
    if (operacion) state.history = state.history.filter(h => h.operacion !== operacion);
    state.history.unshift({operacion,d1,d2,pred,bet:apuesta,won,net:ganancia});
    state.history = state.history.slice(0,CONFIG.historyMax);
    $('detail').textContent = 'Dado 1: ' + d1 + ' · Dado 2: ' + d2 + ' · Suma: ' + (d1+d2);
    $('message').className = 'resultado-msg ' + (won ? 'win' : 'lose');
    $('message').textContent = modoUsuario ? (won ? 'Acierto. Premio neto: +' + fmt(ganancia) : 'Perdiste ' + fmt(apuesta)) + ' créditos.'
      : 'Ganancia de práctica: ' + fmt(ganancia) + ' puntos.';
    if (respuesta && respuesta.pagoAcreditado < respuesta.pago) $('message').textContent += ' Se alcanzó el saldo máximo.';
    renderHistory();
}

/* ===== Eventos e inicio ===== */
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => { const on = x === t; x.classList.toggle('btn-dorado', on); x.classList.toggle('btn-outline-dorado', !on); });
  state.mode = t.dataset.mode; state.choice = null; renderOptions(); updateInfo();
});
document.querySelectorAll('[data-chip]').forEach(c => c.onclick = () => {
  const v = c.dataset.chip; $('betInput').value = v === 'max' ? (modoUsuario ? Math.min(CONFIG.maxBet, Math.floor(state.balance)) : CONFIG.maxBet) : v; updateInfo();
});
$('betInput').addEventListener('input', updateInfo);
$('rollBtn').onclick = roll;
buildDie($('die1')); buildDie($('die2'));
showDie(0, 6, false); showDie(1, 3, false);   // caras iniciales
renderOptions(); updateInfo();

let operarDados;
if (modoUsuario) {
  operarDados = mesaPersistente('/api/dados/lanzar', $('message'), () => {
    state.bloqueo = 'Confirmando la mesa…'; setLocked(true); updateInfo();
  }, (r,ap,animar) => presentarDados(r,r.apuesta,ap.modo === 'sum' ? 'Suma '+Number(ap.prediccion) : ap.modo === 'double' ? 'Doble '+Number(ap.prediccion) : (ap.prediccion === 'par' ? 'Par' : 'Impar'),animar,ap.operacion),
  (estado,aviso,hubo) => {
    setBalance(estado.creditos);
    state.bloqueo = estado.partida ? 'Termina tu partida de '+estado.partida.juego+'.' : '';
    if (aviso || !hubo) $('message').textContent = aviso || state.bloqueo || 'Mesa lista';
    setLocked(Boolean(state.bloqueo)); updateInfo();
  }, estado => {
    const anterior = state.bloqueo;
    state.bloqueo = estado.partida ? 'Termina tu partida de '+estado.partida.juego+'.' : '';
    if (anterior !== state.bloqueo) $('message').textContent = state.bloqueo || 'Mesa lista';
    setLocked(Boolean(state.bloqueo)); updateInfo();
  });
  operarDados();
  window.addEventListener('saldo-actualizado', evento => { setBalance(evento.detail.creditos); updateInfo(); });
} else {
  $('message').textContent = 'Práctica libre';
}
