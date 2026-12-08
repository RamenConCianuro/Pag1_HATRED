(() => {
    const id = nombre => document.getElementById(nombre);
    const formulario = id("form-apuesta");
    const apostar = formulario.querySelector("button");
    let partida = null, practica = null, ocupada = false, bloqueada = false, sincronizacionPendiente = false;

    function controles() {
        apostar.disabled = ocupada || bloqueada || Boolean(partida);
        id("pedir").disabled = id("plantar").disabled = ocupada || bloqueada || !partida || !!partida.resultado;
        id("otra-partida").disabled = ocupada;
    }
    function saldo(n) {
        id("saldo").textContent = id("saldo-final").textContent = n;
    }
    function animar(img, cuadros, ms) {
        const movimiento = Mesa.suave() ? [{opacity:.55},{opacity:1}] : cuadros;
        return img.animate(movimiento, {duration:Mesa.suave() ? 410 : ms, easing:"ease-in-out"}).finished;
    }
    async function cartas(zona, mano, animacion = true) {
        const fila = id(zona);
        while (fila.children.length > mano.length) fila.lastChild.remove();
        for (let i = 0; i < mano.length; i++) {
            const codigo = mano[i];
            let img = fila.children[i];
            if (img?.dataset.carta === codigo) continue;
            const nueva = !img;
            if (nueva) {
                img = new Image();
                fila.append(img);
            } else if (animacion) {
                Mesa.tocar("vuelta");
                await animar(img,[{transform:"rotateY(0)"},{transform:"rotateY(90deg)"}],470);
            }
            img.dataset.carta = codigo;
            img.src = "Imagenes/cards/" + codigo + ".png";
            img.alt = codigo === "BACK" ? "Carta oculta" : codigo;
            if (nueva && animacion) Mesa.tocar("carta");
            if (animacion) await animar(img,nueva ? [{opacity:0,transform:"translate(32px,-21px) rotate(7deg)"},{opacity:1,transform:"none"}]
                : [{transform:"rotateY(-90deg)"},{transform:"rotateY(0)"}],590);
        }
    }
    async function pintar(estado, publicar = true, animacion = true) {
        if (modoUsuario && publicar) confirmarEstadoOperacion(estado);
        if (partida && partida.id !== estado.partida.id) limpiarPartida();
        const nueva = !partida;
        partida = estado.partida;
        const html = document.documentElement;
        html.classList.remove("partida-terminada");
        html.classList.add("en-partida");
        id("resultadoss").style.display = "none";
        if (modoUsuario) saldo(saldoConfirmado ?? estado.creditos);
        if (nueva) await cartas("dealer-cards", partida.dealer, animacion);
        await cartas("player-cards", partida.jugador, animacion);
        id("player-sum").textContent = partida.puntosJugador;
        if (!nueva) await cartas("dealer-cards", partida.dealer, animacion);
        id("dealer-sum").textContent = partida.puntosDealer ?? "";
        if (partida.resultado) {
            html.classList.remove("en-partida");
            html.classList.add("partida-terminada");
            const texto = {ganar:"¡Ganaste!",empatar:"Empate.",perder:"Perdiste."};
            id("resultadoss").textContent = texto[partida.resultado] + (modoUsuario ? "" :
                " Ganancia de práctica: " + (partida.resultado === "ganar" ? partida.apuesta / 2 : 0) + " puntos.");
            id("resultadoss").style.display = "block";
        }
    }
    async function ejecutar(operacion) {
        if (ocupada || bloqueada) return;
        ocupada = true; controles();
        try { await operacion(); }
        catch (error) {
            const mensaje = id(partida ? "resultadoss" : "error-apuesta");
            mensaje.style.display = "block";
            mensaje.textContent = error.message;
            if (modoUsuario) sincronizacionPendiente = true;
        } finally {
            ocupada = false; controles();
            if (sincronizacionPendiente) { sincronizacionPendiente = false; refrescarSaldoMesa(); }
        }
    }
    formulario.onsubmit = e => {
        e.preventDefault();
        if (partida) return;
        ejecutar(async () => {
            const importe = id("monto-apuesta").valueAsNumber;
            id("error-apuesta").textContent = "";
            if (modoUsuario) await pintar(await solicitarPartida("/api/partidas",{juego:"Super 21",apuesta:importe}));
            else { practica = mesaPractica21(importe); await pintar(practica.estado()); }
        });
    };
    for (const accion of ["pedir","plantar"]) {
        id(accion).onclick = () => ejecutar(async () => {
            if (!partida || partida.resultado) return;
            await pintar(modoUsuario ? await solicitarPartida("/api/partidas/accion",{id:partida.id,turno:partida.turno,accion}) : practica.jugar(accion));
        });
    }
    function limpiarPartida() {
        partida = practica = null;
        for (const zona of ["dealer-cards","player-cards","player-sum","dealer-sum"]) id(zona).replaceChildren();
        id("resultadoss").style.display = "none";
        document.documentElement.classList.remove("partida-terminada", "en-partida");
    }
    id("otra-partida").onclick = () => { limpiarPartida(); controles(); };
    if (modoUsuario) ejecutar(async () => {
        const estado = await consultarEstadoMesa();
        saldo(estado.creditos);
        if (estado.partida?.juego === "Super 21") await pintar(estado, false);
        else if (estado.partida) {
            bloqueada = true;
            id("error-apuesta").textContent = "Termina tu partida de " + estado.partida.juego + ".";
        }
    });
    window.addEventListener("saldo-actualizado", e => saldo(e.detail.creditos));
    window.addEventListener("mesa-actualizada", async e => {
        if (!modoUsuario) return;
        if (ocupada) { sincronizacionPendiente = true; return; }
        const estado = e.detail;
        const propia = estado.partida?.juego === "Super 21" ? estado.partida : null;
        ocupada = true; controles();
        try {
            bloqueada = Boolean(estado.partida && !propia);
            if (propia) {
                if (!mismaPartida(partida, propia)) await pintar(estado, false, false);
                else id("resultadoss").style.display = "none";
            } else if (partida && !partida.resultado) {
                const ultima = estado.ultimaPartida;
                if (ultima?.id === partida.id && ultima.resultado) {
                    await pintar({...estado, partida:ultima}, false, false);
                } else {
                    limpiarPartida();
                    id("error-apuesta").textContent = "La partida terminó en otra pestaña.";
                }
            }
            if (bloqueada) id("error-apuesta").textContent = "Termina tu partida de " + estado.partida.juego + ".";
            else if (!partida || propia) id("error-apuesta").textContent = "";
        } finally {
            ocupada = false; controles();
            if (sincronizacionPendiente) { sincronizacionPendiente = false; refrescarSaldoMesa(); }
        }
    });
    controles();
})();
