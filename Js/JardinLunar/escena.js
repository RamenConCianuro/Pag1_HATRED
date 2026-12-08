// Rodillos y sonido
let audio;
let modoSuave = false;
const imagenes = {};
const pausa = ms => new Promise(resolve => setTimeout(resolve, ms));
function iniciarAudio() {
  if (!Mesa.activo) return;
  const Contexto = window.AudioContext || window.webkitAudioContext;
  if (!Contexto) return;
  if (!audio) audio = new Contexto();
  if (audio.state==='suspended') audio.resume().catch(()=>{});
}
function tono(frecuencia, duracion=.09, retardo=0, volumen=.045) {
  if (!Mesa.activo || !audio || audio.state!=='running') return;
  const inicio=audio.currentTime+retardo;
  const onda=audio.createOscillator(), ganancia=audio.createGain();
  onda.type='sine'; onda.frequency.value=frecuencia;
  ganancia.gain.setValueAtTime(.0001,inicio);
  ganancia.gain.exponentialRampToValueAtTime(volumen,inicio+.012);
  ganancia.gain.exponentialRampToValueAtTime(.0001,inicio+duracion);
  onda.connect(ganancia); ganancia.connect(audio.destination);
  onda.start(inicio); onda.stop(inicio+duracion+.01);
}
function icono(id) { const c=new Image(); ilustrar(id,c); return c; }
async function animarRodillo(elemento, inicio, resultado, orden, fijar) {
  const candidatos = Object.keys(imagenes);
  const cinta = document.createElement('div');
  cinta.className = 'cinta';
  cinta.setAttribute('aria-hidden','true');
  const banda = document.createElement('div');
  banda.className = 'banda';
  cinta.style.setProperty('--filas', inicio.length);
  cinta.append(banda);
  elemento.append(cinta);
  function agregar(id) {
    const celda = document.createElement('div');
    celda.className = 'paso-rodillo';
    celda.style.backgroundImage = 'url(' + imagenes[id] + ')';
    banda.append(celda);
  }
  if (modoSuave) {
    for (const grupo of [inicio, inicio.map(()=>candidatos[azar(candidatos.length)]), resultado]) {
      banda.replaceChildren();
      grupo.forEach(agregar);
      await banda.animate([{opacity:.4},{opacity:1}],{duration:450+orden*55}).finished;
    }
  } else {
    const relleno = Array.from({length:4+orden},()=>candidatos[azar(candidatos.length)]);
    const tira = [...resultado,...relleno,...inicio];
    tira.forEach(agregar);
    const recorrido = (tira.length-inicio.length)*100/inicio.length;
    await banda.animate([
      {transform:'translateY(-'+recorrido+'%)',offset:0,easing:'ease-in'},
      {transform:'translateY(-'+(recorrido*.87)+'%)',offset:.18,easing:'linear'},
      {transform:'translateY(-'+(recorrido*.24)+'%)',offset:.62,easing:'cubic-bezier(.12,.55,.28,1)'},
      {transform:'translateY(0)',offset:1}
    ],{duration:2800+orden*320,fill:'forwards'}).finished;
  }
  fijar(); cinta.remove();
  tono(240+orden*42,.065,0,.024);
}

// Líneas
const colores=['#ff928e','#a9df87','#9dadff','#f6a954','#ffe47d','#e4a3e7','#75daa2','#88deea','#ecead9'];
const alturaMarca=[.50,.08,.92,.245,.755,.162,.838,.58,.42];
let vistaLinea=-1, turnoLinea=0, relojLineas;
function limpiarLineas() {
  clearInterval(relojLineas); vistaLinea=-1; turnoLinea=0;
  el('lectura').textContent='';
}
function presentarPremios() {
  if (!premios.length) return;
  const anunciar=()=>{
    const p=premios[turnoLinea];
    vistaLinea=p.linea;
    el('lectura').textContent='Línea '+(p.linea+1)+' · '+p.columnas.length+' símbolos · +'+numero(p.valor)+unidad;
    dibujarPremios();
    const inicioDerecho=p.columnas[0]===4;
    const recorte=inicioDerecho?'inset(0 0 0 100%)':'inset(0 100% 0 0)';
    const trazo=el('trazos');
    trazo.getAnimations().forEach(animacion=>animacion.cancel());
    const cuadros=modoSuave?[{opacity:.3},{opacity:1}]:[{clipPath:recorte},{clipPath:'inset(0)'}];
    trazo.animate(cuadros,{duration:modoSuave?480:870,easing:'ease-out'});
    tono(590+p.linea*23,.12); tono(800+p.linea*23,.17,.085);
  };
  anunciar();
  if(premios.length>1) {
    let mostradas=1;
    relojLineas=setInterval(()=>{
      turnoLinea=(turnoLinea+1)%premios.length;
      anunciar();
      if (++mostradas>=premios.length) clearInterval(relojLineas);
    },1900);
  }
}
function dibujarPremios() {
  const c=el('trazos'), caja=c.getBoundingClientRect();
  if (!caja.width) return;
  for (const marca of document.querySelectorAll('.margen b')) {
    const i=Number(marca.dataset.i);
    marca.classList.toggle('activa',i<activas);
    marca.classList.toggle('premiada',i===vistaLinea);
  }
  const dpr=Math.min(window.devicePixelRatio||1,2);
  c.width=Math.round(caja.width*dpr); c.height=Math.round(caja.height*dpr);
  const g=c.getContext('2d');g.scale(dpr,dpr);
  for (const col of casillas) for (const celda of col) celda.classList.remove('ganadora');
  if (vistaLinea<0) return;
  const patron=lineas[vistaLinea], premio=premios.find(p=>p.linea===vistaLinea);
  const nivel=alturaMarca[vistaLinea]*caja.height;
  g.beginPath(); g.moveTo(0,nivel);
  for(let i=0;i<5;i++) {
    const celda=casillas[i][patron[i]], r=celda.getBoundingClientRect();
    if (premio && premio.columnas.includes(i)) celda.classList.add('ganadora');
    g.lineTo(r.left-caja.left+r.width/2,r.top-caja.top+r.height/2);
  }
  g.lineTo(caja.width,nivel); g.lineJoin='round';g.lineCap='round';
  g.strokeStyle='#293425bd';g.lineWidth=premio?6:4;g.stroke();
  g.strokeStyle=colores[vistaLinea];g.lineWidth=premio?3:2;g.stroke();
  if (!premio) el('lectura').textContent='Recorrido de la línea '+(vistaLinea+1);
}

// Órbita de faroles
let indiceLuz=0, centros=['brote','flor','higo'];
const fichasOrbita=[];
function iluminar(i, rastro=0) {
  indiceLuz=i;
  fichasOrbita.forEach((ficha,j)=>{
    const distancia=(i-j+anillo.length)%anillo.length;
    ficha.classList.toggle('iluminada',distancia===0);
    for (let k=1;k<=3;k++) ficha.classList.toggle('rastro-'+k,distancia===k && k<=rastro);
  });
}
async function moverLuz(destino) {
  const origen=indiceLuz;
  const pasos=anillo.length+(destino-origen+anillo.length)%anillo.length;
  for (let paso=1;paso<=pasos;paso++) {
    const i=(origen+paso)%anillo.length;
    iluminar(i,Math.min(3,paso));
    const tramoFinal=Math.max(0,paso-(pasos-7));
    await pausa((modoSuave?108:110)+tramoFinal*22);
  }
  for (let rastro=2;rastro>=0;rastro--) {
    iluminar(destino,rastro);
    await pausa(85);
  }
}
async function animarFaroles() {
  const faroles=[];
  tablero.forEach((col,i)=>col.forEach((id,f)=>{
    if (id==='farol') faroles.push(casillas[i][f]);
  }));
  el('rodillos').classList.add('anuncio-bonus');
  const destellos=faroles.map((celda,i)=>{
    celda.classList.add('farol-activo');
    tono(480+i*85,.2,.12*i);
    const cuadros=modoSuave
      ? [{opacity:.65},{opacity:1},{opacity:.8},{opacity:1}]
      : [{transform:'scale(.94) rotate(-4deg)'},{transform:'scale(1.16) rotate(5deg)',offset:.38},
         {transform:'scale(1.05) rotate(-3deg)',offset:.70},{transform:'scale(1) rotate(0)'}];
    return celda.firstChild.animate(cuadros,{duration:1350,delay:i*170,easing:'ease-in-out'}).finished;
  });
  await Promise.all(destellos);
  await pausa(560);
  el('rodillos').classList.remove('anuncio-bonus');
  faroles.forEach(celda=>celda.classList.remove('farol-activo'));
}
function prepararEscena() {
  for (const id of Object.keys(simbolos)) imagenes[id]=rutaSimbolo(id);
  const movimiento=el('movimiento');
  function indicarModo() {
    movimiento.textContent=modoSuave?'Animación suave':'Animación completa';
    movimiento.setAttribute('aria-pressed',!modoSuave);
  }
  indicarModo();
  movimiento.onclick=()=>{modoSuave=!modoSuave;indicarModo();};
  for(const lado of ['izq','der']) {
    colores.forEach((color,i)=>{
      const b=document.createElement('b');b.dataset.i=i;b.textContent=i+1;
      b.style.setProperty('--color',color);b.style.top=(alturaMarca[i]*100)+'%';el(lado).append(b);
    });
  }
  const posiciones=[];
  for(let x=1;x<=8;x++) posiciones.push([x,1]);
  for(let y=2;y<=6;y++) posiciones.push([8,y]);
  for(let x=7;x>=1;x--) posiciones.push([x,6]);
  for(let y=5;y>=2;y--) posiciones.push([1,y]);
  anillo.forEach((id,i)=>{
    const f=document.createElement('div');f.className='ficha';
    f.style.gridColumn=posiciones[i][0];f.style.gridRow=posiciones[i][1];
    if(id==='salida'){f.textContent='Salida';f.classList.add('salida');}
    else f.append(icono(id));
    el('orbita').append(f); fichasOrbita.push(f);
  });
  for(const id of centros) {
    const c=document.createElement('div');c.className='centro';c.append(icono(id));el('centrales').append(c);
  }
  for(const [id,f] of Object.entries(factores)) {
    const s=document.createElement('span');s.title=simbolos[id].nombre;s.append(icono(id),'×'+f);el('valores').append(s);
  }
}
