const el = id => document.getElementById(id);
const numero = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const inicial = [
  ['higo','naranja','mora'], ['brote','flor','luna'], ['mora','luna','higo'],
  ['naranja','farol','flor'], ['flor','higo','brote']
];
function pintarColumna(col, i) {
  col.forEach((id,f) => {
    const celda=casillas[i][f];
    ilustrar(id,celda.firstChild);
    celda.setAttribute('aria-label',simbolos[id].nombre);
  });
}
function boton(texto, clase, accion) {
  const b=document.createElement('button');
  b.textContent=texto; b.className=clase; b.onclick=accion;
  return b;
}
function construir() {
  for (let i=0;i<5;i++) {
    const col=document.createElement('div'); col.className='carrete'; col.setAttribute('role','group');
    col.setAttribute('aria-label','Rodillo '+(i+1)); casillas.push([]);
    for (let f=0;f<3;f++) {
      const celda=document.createElement('div'); celda.className='casilla'; celda.setAttribute('role','img');
      celda.append(new Image()); col.append(celda); casillas[i].push(celda);
    }
    el('rodillos').append(col);
  }
  for (const [id,s] of Object.entries(simbolos)) {
    if (!s.pagos) continue;
    const fila=el('tabla').insertRow(); const celda=fila.insertCell();
    const c=new Image(); ilustrar(id,c);
    celda.append(c,s.nombre);
    for (const valor of s.pagos) fila.insertCell().textContent=valor;
  }
  lineas.forEach((patron,i)=>{
    const mapa=document.createElement('div'); mapa.className='mapa'; mapa.textContent='L'+(i+1);
    const c=document.createElement('canvas'); c.width=90; c.height=38;
    c.setAttribute('role','img'); c.setAttribute('aria-label',patron.map(f=>['arriba','centro','abajo'][f]).join(', '));
    const g=c.getContext('2d');
    for (let x=0;x<5;x++) for (let y=0;y<3;y++) {
      g.fillStyle=patron[x]===y?'#e8bc67':'#4a6453'; g.fillRect(2+x*17,3+y*11,14,8);
    }
    mapa.append(c); el('mapas').append(mapa);
  });
}

const conCuenta=Boolean(localStorage.getItem('token'));
const unidad=conCuenta?' créditos':' puntos';
const casillas=[];
const azar=n=>Math.floor(Math.random()*n);
let ultimoPremio=0;
let saldo=0, activas=9, tablero=inicial, premios=[];
let partida=null, practica=null, ocupada=false, bloqueada=false, enOrbita=false, enCartas=false;
let mensaje='', recuperar=false, sincronizacionPendiente=false;

function controles() {
  const libre=!ocupada && !partida && !bloqueada && !recuperar;
  el('saldo').textContent=numero(saldo);
  el('total').textContent=numero(activas*precioLinea);
  el('lineas').textContent=activas;
  el('contador').textContent=activas+(activas===1?' línea activa':' líneas activas');
  el('ganancia').textContent=numero(partida?.pendiente ?? ultimoPremio);
  el('menosLineas').disabled=!libre || activas===1;
  el('masLineas').disabled=!libre || activas===9;
  el('girar').disabled=!libre || (conCuenta && saldo<activas*precioLinea);
  el('controles').hidden=Boolean(partida) || enCartas || enOrbita;
  el('principal').hidden=enCartas || enOrbita;
  el('riesgo').hidden=!enCartas;
  el('sala').hidden=!enOrbita;
  el('mensaje').textContent=mensaje;
  el('indicador').textContent=ocupada?'En juego':(partida?'Premio en juego':'Lista para jugar');
  const panel=el('accionExtra');
  panel.replaceChildren();
  if (recuperar) panel.append(boton('Actualizar partida','btn btn-outline-dorado',sincronizar));
  else if (!ocupada && ['premio','riesgo'].includes(partida?.fase)) {
    const botones=document.createElement('div'); botones.className='botones';
    botones.append(boton('Cobrar '+numero(partida.pendiente)+unidad,'btn btn-dorado',()=>jugar('cobrar')));
    if (partida.fase==='premio') botones.append(boton('Intentar doblar','btn btn-outline-dorado',()=>jugar('doblar')));
    panel.append(botones);
  }
  panel.hidden=!panel.childElementCount;
}
function actualizarCuenta(estado, publicar=true) {
  if (conCuenta && publicar) confirmarEstadoOperacion(estado);
  saldo=estado.creditos;
  partida=estado.partida;
}
async function comenzar() {
  if (conCuenta) {
    return solicitarPartida('/api/partidas',{juego:'Gabinete de Ámbar',lineas:activas});
  }
  practica=crearJardin(activas);
  return {creditos:0,partida:vistaJardin(practica)};
}
async function accion(tipo,indice) {
  if (conCuenta) return solicitarPartida('/api/partidas/accion',{
    id:partida.id,turno:partida.turno,accion:tipo,indice
  });
  const resultado=avanzarJardin(practica,tipo,indice,azar);
  return {creditos:0,partida:{...vistaJardin(practica),resultado}};
}
function mostrarError(error) {
  recuperar=true; mensaje=error.message+' Actualiza para continuar.';
  if (conCuenta && (error.status === 409 || error.message === "La partida cambió. Actualizando la mesa.")) sincronizacionPendiente=true;
}
async function sincronizar() {
  if (ocupada) return;
  ocupada=true; recuperar=false; bloqueada=false; mensaje='Cargando partida…';controles();
  try {
    const estado=conCuenta?await consultarEstadoMesa():{creditos:saldo,partida:practica?.fase!=='fin' && practica?vistaJardin(practica):null};
    if (estado.partida && conCuenta && estado.partida.juego!=='Gabinete de Ámbar') {
      saldo=estado.creditos;partida=null;bloqueada=true;enCartas=false;enOrbita=false;
      mensaje='Tienes una partida pendiente de '+estado.partida.juego+'. Termínala para jugar aquí.';
    } else {
      actualizarCuenta(estado,false);
      if (partida) await continuar(false);
      else {
        enOrbita=false; enCartas=false;
        mensaje=conCuenta?'Selecciona las líneas para jugar con tu cuenta.':'Práctica libre. Elige las líneas y gira.';
      }
    }
  } catch(error) {mostrarError(error);}
  finally {ocupada=false;controles();dibujarPremios(); revisarSincronizacion();}
}
async function girar() {
  if (ocupada || partida || bloqueada || recuperar || (conCuenta && saldo<activas*precioLinea)) return;
  ultimoPremio=0;iniciarAudio();ocupada=true;limpiarLineas();premios=[];mensaje='Girando…';controles();dibujarPremios();
  try {
    actualizarCuenta(await comenzar());
    await continuar(true);
  } catch(error){mostrarError(error);}
  finally {ocupada=false;controles(); revisarSincronizacion();}
}
async function continuar(animar) {
  activas=partida.activas;
  if (partida.fase==='inicio') { actualizarCuenta(await accion('girar')); animar=true; }
  const anterior=tablero;
  tablero=partida.tablero;premios=partida.premios;
  enCartas=false;enOrbita=false;controles();
  if (animar) {
    await Promise.all(Array.from(el('rodillos').children,(col,i)=>
      animarRodillo(col,anterior[i],tablero[i],i,()=>pintarColumna(tablero[i],i))));
  } else tablero.forEach(pintarColumna);
  if (partida.fase==='bonus') {
    if (animar) {
      mensaje=(partida.rondas+2)+' faroles · '+partida.rondas+(partida.rondas===1?' intento':' intentos');controles();
      await animarFaroles();
    }
    await jugarOrbita();
  }
  if (partida.fase==='riesgo') abrirMesa();
  else {
    mensaje=partida.pendiente?'Premio de '+numero(partida.pendiente)+unidad:'Sin premio en este giro.';
    if (partida.resultado) partida=null;
    controles();presentarPremios();
  }
}
async function jugarOrbita() {
  enOrbita=true;enCartas=false;
  centros=partida.bonus?.centro || ['brote','flor','higo'];iluminar(partida.bonus?.destino || 0);
  const celdas=Array.from(el('centrales').children);
  celdas.forEach((c,i)=>{c.classList.remove('acierto');c.replaceChildren(icono(centros[i]));});
  el('restantes').textContent=partida.rondas+(partida.rondas===1?' intento':' intentos');
  el('objetivo').textContent='Comienza la órbita';mensaje='Bonus automático';controles();
  await pausa(700);
  while (partida.fase==='bonus') {
    const estado=await accion('bonus'), b=estado.partida.bonus;
    if (!b) {actualizarCuenta(estado);break;}
    el('objetivo').textContent='Luz en movimiento';mensaje='Girando en la órbita…';controles();
    const giros=celdas.map((c,i)=>{
      c.classList.remove('acierto');c.replaceChildren(icono(centros[i]));
      return animarRodillo(c,[centros[i]],[b.centro[i]],i,()=>ilustrar(b.centro[i],c.firstChild));
    });
    await Promise.all([moverLuz(b.destino),...giros]);
    centros=b.centro;actualizarCuenta(estado);
    const id=anillo[b.destino];
    centros.forEach((c,i)=>{
      if (c!==id) return;
      const etiqueta=document.createElement('span');etiqueta.textContent='+'+numero(b.unitario);
      celdas[i].classList.add('acierto');celdas[i].append(etiqueta);
    });
    el('objetivo').textContent=id==='salida'?'Salida':simbolos[id].nombre+' ×'+factores[id];
    el('restantes').textContent=partida.rondas+(partida.rondas===1?' intento':' intentos');
    mensaje=id==='salida'?'Salida. Se consumió un intento.':(b.extra?'Sumas '+numero(b.extra)+unidad+'.':'Sin coincidencias.');
    if (b.extra) tono(690,.15);
    controles();await pausa(partida.rondas?1550:1900);
  }
  enOrbita=false;
}
function rutaCarta(carta){return 'Imagenes/cards/'+carta+'.png';}
function abrirMesa() {
  limpiarLineas();enCartas=true;enOrbita=false;
  el('cartaMesa').src=rutaCarta(partida.mesa);
  el('cartaMesa').alt='Carta de la mesa: '+partida.mesa;
  const grupo=el('opcionesCartas');grupo.replaceChildren();
  for (let i=0;i<4;i++) {
    const opcion=boton('','carta-riesgo',()=>jugar('elegir',i));
    opcion.setAttribute('aria-label','Elegir carta '+(i+1));
    const img=new Image();img.alt='Carta boca abajo';img.src=rutaCarta('BACK');
    opcion.append(img);grupo.append(opcion);
  }
  mensaje='Intento '+(partida.intentos+1)+' de 3 · Elige una carta mayor que la de la mesa.';
}
async function voltearCarta(indice,carta,seleccionada) {
  const boton=el('opcionesCartas').children[indice];
  const img=boton.firstChild;
  const frente=new Image();
  frente.src=rutaCarta(carta);
  await frente.decode().catch(()=>{});
  if (!modoSuave) {
    await img.animate([{transform:'rotateY(0)'},{transform:'rotateY(90deg)'}],
      {duration:seleccionada?490:280}).finished;
  }
  img.src=frente.src;
  img.alt=(seleccionada?'Tu carta: ':'Carta: ')+carta;
  boton.setAttribute('aria-label',img.alt);
  if (seleccionada) boton.classList.add('descubierta');
  const cuadros=modoSuave?[{opacity:.25},{opacity:1}]:[{transform:'rotateY(-90deg)'},{transform:'rotateY(0)'}];
  await img.animate(cuadros,{duration:seleccionada?560:350}).finished;
}
async function revelar(elegida) {
  await voltearCarta(elegida.indice,elegida.carta,true);
  mensaje='Mesa '+partida.mesa+' · Tu carta '+elegida.carta;
  controles();
  if (elegida.cartas) {
    await Promise.all(elegida.cartas.map((carta,i)=>{
      if (i!==elegida.indice) return voltearCarta(i,carta,false);
    }));
  }
  await pausa(1550);
}
async function jugar(tipo,indice) {
  if (ocupada || !partida || recuperar) return;
  iniciarAudio();ocupada=true;
  for(const b of el('opcionesCartas').children) b.disabled=true;
  const saldoAnterior=saldo;
  controles();
  try {
    const estado=await accion(tipo,indice);
    actualizarCuenta(estado);
    if (tipo==='elegir' && partida.elegida) await revelar(partida.elegida);
    enCartas=partida.fase==='riesgo';
    if (enCartas) abrirMesa();
    else if (partida.resultado) {
      ultimoPremio=conCuenta ? saldo-saldoAnterior : partida.pendiente;
      mensaje=conCuenta ? 'Cobraste '+numero(ultimoPremio)+' créditos.' : 'Premio de práctica: '+numero(ultimoPremio)+' puntos.';
      if (conCuenta && saldo-saldoAnterior<partida.pendiente) mensaje+=' Saldo máximo: 10.000 créditos.';
      partida=null;
    } else {
      mensaje=partida.elegida?.diferencia===0?'Empate. Conservas tu premio.':'Duplicaste tu premio.';
    }
  } catch(error){mostrarError(error);}
  finally{ocupada=false;controles(); revisarSincronizacion();}
}
function ajustar(paso) {
  if (ocupada || partida || bloqueada || recuperar) return;
  activas=Math.min(9,Math.max(1,activas+paso));premios=[];limpiarLineas();vistaLinea=activas-1;
  controles();dibujarPremios();
}
construir();prepararEscena();tablero.forEach(pintarColumna);
el('tipoSaldo').textContent=conCuenta?'Créditos de cuenta':'Créditos de práctica';
el('menosLineas').onclick=()=>ajustar(-1);el('masLineas').onclick=()=>ajustar(1);
el('girar').onclick=girar;

window.addEventListener('resize',dibujarPremios);
window.addEventListener('saldo-actualizado',e=>{
  if (conCuenta && !ocupada && !partida && Number.isFinite(e.detail?.creditos)) {
    saldo=e.detail.creditos;controles();
  }
});
function revisarSincronizacion() {
  if (sincronizacionPendiente) { sincronizacionPendiente=false; refrescarSaldoMesa(); }
}
window.addEventListener('mesa-actualizada',e=>{
  if (!conCuenta) return;
  if (ocupada) { sincronizacionPendiente=true; return; }
  const estado=e.detail;
  const propia=estado.partida?.juego==='Gabinete de Ámbar'?estado.partida:null;
  const anterior=bloqueada;
  saldo=estado.creditos;
  bloqueada=Boolean(estado.partida && !propia);
  if (propia) {
    if (mismaPartida(partida,propia) && !recuperar) { controles(); return; }
    partida=propia; recuperar=false; enCartas=false; enOrbita=false;
    activas=partida.activas;
    limpiarLineas();
    tablero=partida.tablero || inicial; premios=partida.premios || [];
    tablero.forEach(pintarColumna);
    if (partida.fase==='riesgo') abrirMesa();
    else if (partida.fase==='premio') mensaje='Premio de '+numero(partida.pendiente)+unidad;
    else {
      // Una consulta nunca inicia un giro ni consume un intento de bonus.
      recuperar=true; mensaje='Partida sincronizada. Pulsa Actualizar partida para continuar.';
    }
  } else if (partida || recuperar || anterior || bloqueada) {
    const ultima=estado.ultimaPartida;
    const terminada=partida && ultima?.id===partida.id && ultima.resultado;
    if (terminada) {
      tablero=ultima.tablero || tablero; premios=ultima.premios || [];
      tablero.forEach(pintarColumna); ultimoPremio=ultima.pendiente || 0;
    }
    partida=null; recuperar=false; enCartas=false; enOrbita=false;
    mensaje=bloqueada?'Tienes una partida pendiente de '+estado.partida.juego+'. Termínala para jugar aquí.':
      (terminada?'Partida cerrada en otra pestaña. Saldo sincronizado.':'Selecciona las líneas para jugar con tu cuenta.');
  }
  controles();dibujarPremios();
});
sincronizar();
