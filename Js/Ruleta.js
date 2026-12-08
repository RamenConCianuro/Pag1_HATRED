(() => {
    const id = nombre => document.getElementById(nombre);
    const cuenta = Boolean(localStorage.getItem("token"));
    const mesa = id("mesa-ruleta"), capa = id("capa"), mira = id("mira");
    const botones = [...document.querySelectorAll(".acciones-ruleta button")];
    const huecos = [...document.querySelectorAll(".recamara")];
    const pausa = ms => new Promise(fin => setTimeout(fin, ms));
    let fase = "cargando", ocupado = false, saldo = 0, partida = null;
    let seguros = 0, destino = 0, angulo = 0, frame = 0, pulso = null;
    let sincronizacionPendiente = false;

    function mostrar(f, texto) {
        fase = f;
        mesa.dataset.fase = f;
        id("mensaje").textContent = texto;
        controles();
    }
    function controles() {
        const elegir = fase === "colocar" && !ocupado && (!cuenta || saldo > 0);
        id("seleccion").hidden = !elegir;
        huecos.forEach(b => b.disabled = !elegir);
        const visibles = {disparos:["disparar","desistir"],
            fin:["reiniciar"], error:["reiniciar"]};
        for (const b of botones) {
            b.hidden = !(visibles[fase] || []).includes(b.id);
            b.disabled = ocupado || b.hidden || fase === "frenando";
        }
        id("reiniciar").textContent = fase === "error" ? "Reintentar" : "Jugar de nuevo";
        mesa.setAttribute("aria-busy", String(ocupado));
        id("saldo").textContent = saldo;
        id("multiplicador").textContent = "×" + (mesa.dataset.perdida === "si" ? 0 : 1 + seguros / 2);
        id("siguiente").textContent = fase === "fin" ? "—" : "×" + (1 + (seguros + 1) / 2);
        id("ganancia-prueba").textContent = mesa.dataset.perdida === "si" ? 0 : seguros / 2;
    }
    function pose(grados) {
        angulo = grados;
        capa.style.transform = 'rotate(' + grados + 'deg)';
    }
    function limpiar() {
        cancelAnimationFrame(frame);
        pulso?.cancel();
        pulso = null;
        seguros = 0; partida = null;
        pose(0);
        mesa.dataset.perdida = "";
        mira.hidden = true;
        mira.style.transform = "rotate(0deg)";
        id("simbolo").hidden = id("bala").hidden = true;
    }
    async function iniciarGiro() {
        id("bala").hidden = true;
        mira.hidden = true;
        // El resultado de práctica no depende del ángulo visible del cilindro.
        if (!cuenta) destino = azar6();
        const final = azar6() * 60;
        const inicio = angulo;
        const distancia = 2160 + ((final - inicio) % 360 + 360) % 360;
        const duracion = 2800;
        const comienzoFreno = .45;
        const t0 = performance.now();
        let pasoAnterior = -1, ultimoSonido = -Infinity;
        mostrar("girando", "El cilindro está girando…");
        await new Promise(fin => {
            function avanzar(t) {
                const p = Math.min(1, Math.max(0, (t - t0) / duracion));
                const q = Math.max(0, (p - comienzoFreno) / (1 - comienzoFreno));
                const avance = (p - (1 - comienzoFreno) * q * q / 2) / ((1 + comienzoFreno) / 2);
                const grados = inicio + distancia * avance;
                if (p >= comienzoFreno && fase === "girando") {
                    mostrar("frenando", "El cilindro se está deteniendo.");
                }
                pose(grados % 360);
                const paso = Math.floor(grados / 60);
                if (paso !== pasoAnterior && t - ultimoSonido >= 55) {
                    Mesa.tocar("cilindro");
                    ultimoSonido = t;
                    pasoAnterior = paso;
                }
                if (p < 1) frame = requestAnimationFrame(avanzar);
                else { pose(final); fin(); }
            }
            frame = requestAnimationFrame(avanzar);
        });
        if (cuenta && await turno("detener")) {
            mesa.dataset.perdida = partida.resultado === "perder" ? "si" : "";
            mostrar("fin", "Ronda cerrada. Saldo actual: " + saldo + " créditos.");
            return;
        }
        Mesa.tocar("parada");
        apuntar();
        mostrar("disparos", "Elige Disparar o Desistir.");
    }
    function azar6() {
        const valor = new Uint32Array(1);
        do { crypto.getRandomValues(valor); } while (valor[0] >= 4294967292);
        return valor[0] % 6;
    }
    function apuntar() {
        mira.hidden = false;
        mira.style.transform = "rotate(" + seguros * 60 + "deg)";
    }
    async function cargar() {
        limpiar();
        mostrar("cargando", "Preparando la mesa…");
        if (cuenta) {
            const estado = await consultarEstadoMesa();
            saldo = estado.creditos;
            if (estado.partida) {
                if (estado.partida.juego !== "Ruleta Rusa") {
                    mostrar("error", "Termina tu partida de " + estado.partida.juego + ".");
                    return;
                }
                partida = estado.partida;
                seguros = partida.seguros;
                saldo = partida.saldoProvisional;
                if (partida.fase === "girando") await iniciarGiro();
                else { apuntar(); mostrar("disparos", "Ronda retomada. Puedes disparar o desistir."); }
                return;
            }
        }
        mostrar("colocar", cuenta && saldo <= 0 ? "Saldo insuficiente para iniciar una ronda." : "Elige una de las seis recámaras.");
    }
    async function colocar(pos) {
        if (cuenta) {
            const estado = await solicitarPartida("/api/partidas", {juego:"Ruleta Rusa"});
            confirmarEstadoOperacion(estado);
            partida = estado.partida;
            if (partida.fase !== "girando") { await cargar(); return; }
            saldo = partida.saldoProvisional;
        }
        id("bala").className = "r" + pos;
        id("bala").hidden = false;
        Mesa.tocar("carga");
        mostrar("colocando", "Bala colocada en la recámara " + (pos+1) + ".");
        await pausa(1050);
        await iniciarGiro();
    }
    async function turno(accion) {
        const estado = await solicitarPartida("/api/partidas/accion", {id:partida.id,turno:partida.turno,accion});
        confirmarEstadoOperacion(estado);
        partida = estado.partida;
        saldo = partida.resultado ? estado.creditos : partida.saldoProvisional;
        seguros = partida.seguros;
        return partida.resultado;
    }
    function simbolo(archivo, fijo) {
        const img = id("simbolo");
        pulso?.cancel();
        img.src = "Imagenes/" + archivo;
        img.hidden = false;
        pulso = img.animate([{opacity:0},{opacity:1,offset:.28},{opacity:1,offset:.78},{opacity:fijo?1:0}],
            {duration:1350,easing:"ease-in-out"});
        pulso.onfinish = () => { img.hidden = !fijo; };
    }
    async function decidir(accion) {
        let resultado;
        if (cuenta) resultado = await turno(accion);
        else if (accion === "desistir") resultado = seguros ? "ganar" : "empatar";
        else if (seguros === destino) resultado = "perder";
        else if (++seguros === 5) resultado = "ganar";
        if (accion === "disparar") {
            Mesa.tocar(resultado === "perder" ? "parada" : "paso");
            simbolo(resultado === "perder" ? "calavera.png" : "simbolo_dinero.png", !!resultado);
            apuntar();
        }
        if (!resultado) { mostrar("disparos", "Recámara vacía. Puedes continuar o desistir."); return; }
        if (resultado === "perder" && accion === "disparar") {
            // La bala solo se revela al cerrar una ronda perdida.
            const recamara = (seguros - Math.round(angulo / 60) + 6) % 6;
            id("bala").className = "r" + recamara;
            id("bala").hidden = false;
        }
        mesa.dataset.perdida = resultado === "perder" ? "si" : "";
        const ganancia = resultado === "perder" ? 0 : seguros/2;
        mostrar("fin", (resultado === "perder" ? "Salió la bala. " : "Ronda cerrada. ") +
            (cuenta ? "Saldo final: " + saldo + " créditos." : "Ganancia de práctica: " + ganancia + " puntos."));
    }
    async function ejecutar(accion) {
        if (ocupado) return;
        ocupado = true;
        controles();
        try { await accion(); }
        catch (e) {
            cancelAnimationFrame(frame);
            mostrar("error", e.message + " Pulsa Reintentar para recuperar la mesa.");
            if (cuenta) sincronizacionPendiente = true;
        } finally {
            ocupado = false; controles();
            if (sincronizacionPendiente) { sincronizacionPendiente = false; refrescarSaldoMesa(); }
        }
    }
    huecos.forEach(b => b.onclick = () => ejecutar(() => colocar(Number(b.dataset.pos))));
    id("disparar").onclick = () => ejecutar(() => decidir("disparar"));
    id("desistir").onclick = () => ejecutar(() => decidir("desistir"));
    id("reiniciar").onclick = () => ejecutar(cargar);
    window.addEventListener("saldo-actualizado", e => {
        if (cuenta && fase === "colocar" && !ocupado) {
            saldo = e.detail.creditos;
            mostrar("colocar", saldo > 0 ? "Elige una de las seis recámaras." : "Saldo insuficiente para iniciar una ronda.");
        }
    });
    window.addEventListener("mesa-actualizada", e => {
        if (!cuenta) return;
        if (ocupado) { sincronizacionPendiente = true; return; }
        const estado = e.detail;
        const propia = estado.partida?.juego === "Ruleta Rusa" ? estado.partida : null;
        if (propia) {
            if (mismaPartida(partida, propia) && fase === "disparos") return;
            // Consultar el estado no dispara ni detiene el tambor de otra pestaña.
            if (partida?.id !== propia.id) limpiar();
            partida = propia;
            seguros = partida.seguros;
            saldo = partida.saldoProvisional;
            id("bala").hidden = true;
            if (partida.fase === "girando") {
                mostrar("error", "Ronda iniciada. Pulsa Reintentar para retomar el giro.");
            } else {
                apuntar();
                mostrar("disparos", "Ronda sincronizada. Puedes disparar o desistir.");
            }
            return;
        }
        if (partida && !partida.resultado) {
            const ultima = estado.ultimaPartida;
            const terminada = ultima?.id === partida.id && ultima.resultado;
            limpiar();
            saldo = estado.creditos;
            if (terminada) {
                partida = ultima;
                seguros = ultima.seguros;
                mesa.dataset.perdida = ultima.resultado === "perder" ? "si" : "";
                mostrar("fin", "Ronda cerrada en otra pestaña. Saldo actual: " + saldo + " créditos.");
            }
        }
        if (estado.partida) {
            saldo = estado.creditos;
            mostrar("error", "Termina tu partida de " + estado.partida.juego + ".");
        } else if (fase !== "fin") {
            saldo = estado.creditos;
            mostrar("colocar", saldo > 0 ? "Elige una de las seis recámaras." : "Saldo insuficiente para iniciar una ronda.");
        } else {
            saldo = estado.creditos;
            controles();
        }
    });
    window.addEventListener("pagehide", () => cancelAnimationFrame(frame));
    window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
    ejecutar(cargar);
})();
