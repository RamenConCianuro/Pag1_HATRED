// Símbolos y líneas
const simbolos = {
  brote:   {nombre:'Ficha granate', peso:12, pagos:[3,8,20]},
  naranja: {nombre:'Dados de marfil', peso:11, pagos:[3,10,26]},
  higo:    {nombre:'Monedas', peso:10, pagos:[4,12,35]},
  mora:    {nombre:'Rubí', peso:9, pagos:[5,16,45]},
  flor:    {nombre:'Rueda', peso:8, pagos:[6,20,60]},
  luna:    {nombre:'Medallón · comodín', peso:1, pagos:[9,32,90]},
  farol:   {nombre:'Farol · bonus'}
};
const lineas = [
  [1,1,1,1,1], [0,0,0,0,0], [2,2,2,2,2],
  [0,1,2,1,0], [2,1,0,1,2], [0,0,1,0,0],
  [2,2,1,2,2], [1,2,2,2,1], [1,0,0,0,1]
];
const urna = [];
for (const [id,s] of Object.entries(simbolos)) {
  for (let i=0;i<s.peso;i++) urna.push(id);
}

function nuevoCarrete(azar) {
  const columna = Array.from({length:3}, () => urna[azar(urna.length)]);
  if (azar(7) === 0) columna[azar(3)] = 'farol';
  return columna;
}
function evaluar(tablero, activas) {
  const premios = [];
  let total = 0;
  for (let i=0;i<activas;i++) {
    const fila = lineas[i];
    let mejor = 0;
    let casillasPremio = [];
    for (const [id,s] of Object.entries(simbolos)) {
      if (!s.pagos) continue;
      for (const orden of [[0,1,2,3,4],[4,3,2,1,0]]) {
        const grupo = [];
        for (const col of orden) {
          const actual = tablero[col][fila[col]];
          if (actual !== id && actual !== 'luna') break;
          grupo.push(col);
        }
        if (grupo.length < 3) continue;
        const pago = s.pagos[grupo.length-3] * activas;
        if (pago>mejor) { mejor=pago; casillasPremio=grupo; }
      }
    }
    if (mejor>0) {
      premios.push({linea:i, columnas:casillasPremio, valor:mejor});
      total+=mejor;
    }
  }
  const faroles = tablero.filter(col => col.includes('farol')).length;
  return {premios, total, bonus:Math.max(0,faroles-2)};
}

const factores={brote:1,naranja:2,higo:3,mora:4,flor:6,luna:8};
const anillo=[
  'salida','naranja','mora','brote','flor','higo','brote','salida',
  'mora','higo','luna','brote','salida','flor','naranja','higo',
  'brote','mora','naranja','salida','brote','higo','flor','naranja'
];

const valoresCarta=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const precioLinea=10;
function crearJardin(activas) {
  return {activas, apuesta:activas*precioLinea, fase:'inicio', pendiente:0, rondas:0, intentos:0, premios:[]};
}
function terminarJardin(p) {
  p.fase='fin';
  if (p.pendiente===p.apuesta) return 'empatar';
  return p.pendiente>p.apuesta?'ganar':'perder';
}
function avanzarJardin(p,accion,indice,azar) {
  if (p.fase==='inicio' && accion==='girar') {
    p.tablero=Array.from({length:5},()=>nuevoCarrete(azar));
    const r=evaluar(p.tablero,p.activas);
    p.premios=r.premios; p.pendiente=r.total; p.rondas=r.bonus;
    p.fase=p.rondas?'bonus':'premio';
  } else if (p.fase==='bonus' && accion==='bonus') {
    const destino=azar(anillo.length);
    const centro=Array.from({length:3},()=>urna[azar(urna.length)]);
    const objetivo=anillo[destino];
    const unitario=(factores[objetivo] || 0)*p.apuesta;
    const extra=centro.filter(id=>id===objetivo).length*unitario;
    p.bonus={destino,centro,unitario,extra};
    p.pendiente+=extra;
    if (objetivo==='salida') p.rondas--;
    if (p.rondas===0) p.fase='premio';
  } else if (['premio','riesgo'].includes(p.fase) && accion==='cobrar') {
    return terminarJardin(p);
  } else if (p.fase==='premio' && accion==='doblar') {
    const mazo=[];
    for (const pinta of ['C','D','H','S']) for (const valor of valoresCarta) mazo.push(valor+'-'+pinta);
    function sacar(){return mazo.splice(azar(mazo.length),1)[0];}
    p.mesa=sacar(); p.ocultas=Array.from({length:4},sacar);
    p.elegida=null; p.fase='riesgo';
  } else if (p.fase==='riesgo' && accion==='elegir' && Number.isInteger(indice) && indice>=0 && indice<4) {
    const carta=p.ocultas[indice];
    const diferencia=valoresCarta.indexOf(carta.split('-')[0])-valoresCarta.indexOf(p.mesa.split('-')[0]);
    p.elegida={indice,carta,diferencia,cartas:p.ocultas.slice()};
    delete p.ocultas;
    p.intentos++;
    if (diferencia<0) p.pendiente=0;
    if (diferencia>0) p.pendiente*=2;
    if (p.intentos===3) return terminarJardin(p);
    p.fase='premio';
  } else {
    throw new Error('Esa jugada no está disponible.');
  }
  if (p.fase==='premio' && p.pendiente===0) return terminarJardin(p);
  return null;
}
function vistaJardin(p) {
  return {fase:p.fase,activas:p.activas,pendiente:p.pendiente,rondas:p.rondas,intentos:p.intentos,
    tablero:p.tablero,premios:p.premios,bonus:p.bonus,mesa:p.mesa,elegida:p.elegida};
}
if (typeof module!=='undefined' && module.exports) module.exports={crearJardin,avanzarJardin,vistaJardin};
