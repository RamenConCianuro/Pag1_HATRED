/* Ruleta Americana: modo cuenta (créditos y resultado desde la API) y modo invitado (puntos demo locales). */
(function () {
    const TAU = Math.PI * 2;
    const conCuenta = Boolean(localStorage.getItem("token"));
    const SALDO_DEMO = 1000;
    const FICHAS = [10, 50, 100, 500, 1000];
    const MINIMA = FICHAS[0];

    // Orden real de la rueda americana (37 representa la casilla 00)
    const ORDEN = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
    const ROJOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const etiqueta = n => (n === 37 ? "00" : String(n));
    const esCero = n => n === 0 || n === 37;
    const colorDe = n => (esCero(n) ? "verde" : ROJOS.has(n) ? "rojo" : "negro");
    const claseDe = n => ({ verde: "g", rojo: "r", negro: "b" })[colorDe(n)];
    const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const fmt = n => Number(n).toLocaleString("es-ES");
    const $ = id => document.getElementById(id);

    const S = { saldo: 0, ficha: 100, apuestas: [], ultima: [], girando: false, bloqueada: false, giros: 0, angulo: 0 };
    const zonas = {};   // clave -> { numeros, pago }
    const centros = {}; // clave -> posición de la ficha en el tablero
    const tablero = $("tablero");

    /* ---------- Azar del modo invitado: rechazo sobre 32 bits, 38 casillas equiprobables ---------- */
    function azar38() {
        const a = new Uint32Array(1), limite = Math.floor(4294967296 / 38) * 38;
        do { crypto.getRandomValues(a); } while (a[0] >= limite);
        return a[0] % 38;
    }

    /* ---------- Tablero ---------- */
    function construir() {
        const u = Math.max(36, Math.min(56, Math.floor(($("tablero-wrap").clientWidth - 12) / 14)));
        tablero.innerHTML = "";
        tablero.style.setProperty("--u", u + "px");
        tablero.style.width = 14 * u + 12 + "px";
        tablero.style.height = 4.8 * u + 12 + "px";

        const celda = (clave, numeros, pago, x, y, w, h, clase, html) => {
            zonas[clave] = { numeros, pago };
            centros[clave] = { x: x + w / 2, y: y + h / 2 };
            const d = document.createElement("div");
            d.className = "celda " + clase;
            d.dataset.k = clave;
            d.tabIndex = 0;
            d.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
            d.innerHTML = html;
            tablero.appendChild(d);
        };
        const punto = (numeros, cx, cy) => {
            const clave = "x:" + numeros.join("-"), s = Math.max(16, 0.34 * u);
            zonas[clave] = { numeros, pago: { 2: 17, 3: 11, 4: 8, 6: 5 }[numeros.length] };
            centros[clave] = { x: cx, y: cy };
            const d = document.createElement("div");
            d.className = "punto";
            d.dataset.k = clave;
            d.style.cssText = `left:${cx}px;top:${cy}px;width:${s}px;height:${s}px`;
            tablero.appendChild(d);
        };

        celda("n:37", [37], 35, 0, 0, u, 1.5 * u, "g", "00");
        celda("n:0", [0], 35, 0, 1.5 * u, u, 1.5 * u, "g", "0");
        for (let n = 1; n <= 36; n++) {
            const c = Math.floor((n - 1) / 3), r = 2 - ((n - 1) % 3);
            celda("n:" + n, [n], 35, u + c * u, r * u, u, u, claseDe(n), n);
        }
        for (let k = 1; k <= 3; k++) {
            celda("col" + k, rango(1, 36).filter(n => n % 3 === k % 3), 2, 13 * u, (3 - k) * u, u, u, "o", "2:1");
            celda("d" + k, rango(12 * k - 11, 12 * k), 2, u + (k - 1) * 4 * u, 3 * u, 4 * u, 0.9 * u, "o", ["1ª docena", "2ª docena", "3ª docena"][k - 1]);
        }
        [
            ["low", rango(1, 18), "1-18"],
            ["even", rango(1, 36).filter(n => n % 2 === 0), "Par"],
            ["red", [...ROJOS], '<i class="rombo r"></i>'],
            ["black", rango(1, 36).filter(n => !ROJOS.has(n)), '<i class="rombo b"></i>'],
            ["odd", rango(1, 36).filter(n => n % 2), "Impar"],
            ["high", rango(19, 36), "19-36"]
        ].forEach((e, i) => celda(e[0], e[1], 1, u + i * 2 * u, 3.9 * u, 2 * u, 0.9 * u, "o", e[2]));

        for (let n = 1; n <= 36; n++) {
            const c = Math.floor((n - 1) / 3), r = 2 - ((n - 1) % 3), x0 = u + c * u, y0 = r * u;
            if (c < 11) punto([n, n + 3], x0 + u, y0 + u / 2);
            if (r < 2) punto([n, n - 1], x0 + u / 2, y0 + u);
            if (c < 11 && r < 2) punto([n, n + 3, n - 1, n + 2], x0 + u, y0 + u);
            if (r === 2) punto([n, n + 1, n + 2], x0 + u / 2, 3 * u);
            if (r === 2 && c < 11) punto(rango(n, n + 5), x0 + u, 3 * u);
        }
        punto([0, 37], u / 2, 1.5 * u);
        punto([0, 1], u, 2.5 * u);
        punto([37, 3], u, 0.5 * u);
        punto([0, 2], u, 1.75 * u);
        punto([37, 2], u, 1.25 * u);
        dibujarPantalla();
    }

    tablero.addEventListener("mouseover", e => {
        tablero.querySelectorAll(".resaltada").forEach(x => x.classList.remove("resaltada"));
        const k = e.target.closest("[data-k]")?.dataset.k;
        if (!k) return;
        zonas[k].numeros.forEach(n => tablero.querySelector(`[data-k="n:${n}"]`)?.classList.add("resaltada"));
    });
    tablero.addEventListener("mouseleave", () => tablero.querySelectorAll(".resaltada").forEach(x => x.classList.remove("resaltada")));
    tablero.addEventListener("click", e => { const k = e.target.closest("[data-k]")?.dataset.k; if (k) colocar(k); });
    tablero.addEventListener("keydown", e => {
        const k = e.target.dataset?.k;
        if (k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); colocar(k); }
    });
    tablero.addEventListener("contextmenu", e => {
        const k = e.target.closest("[data-k]")?.dataset.k;
        if (k) { e.preventDefault(); quitar(k); }
    });

    /* ---------- Apuestas y saldo ---------- */
    const total = () => S.apuestas.reduce((a, p) => a + p.monto, 0);
    function mensaje(texto, clase = "") {
        const m = $("mensaje");
        m.className = "resultado-msg " + clase;
        m.textContent = texto;
    }
    function colocar(clave, monto = S.ficha) {
        if (S.girando || S.bloqueada) return;
        if (S.saldo < monto) { mensaje("Saldo insuficiente para esa ficha."); return; }
        S.saldo -= monto;
        S.apuestas.push({ clave, monto });
        mensaje("");
        dibujarPantalla();
    }
    function quitar(clave) {
        if (S.girando) return;
        for (let i = S.apuestas.length - 1; i >= 0; i--) {
            if (S.apuestas[i].clave === clave) { S.saldo += S.apuestas[i].monto; S.apuestas.splice(i, 1); break; }
        }
        dibujarPantalla();
    }
    function dibujarPantalla() {
        const sumas = {};
        S.apuestas.forEach(p => { sumas[p.clave] = (sumas[p.clave] || 0) + p.monto; });
        tablero.querySelectorAll(".ficha").forEach(e => e.remove());
        for (const k in sumas) {
            if (!centros[k]) continue;
            const v = sumas[k], d = document.createElement("div");
            d.className = "ficha c" + FICHAS.slice().reverse().find(x => v >= x);
            d.textContent = v >= 1000 ? (v / 1000).toString().replace(".", ",") + "k" : v;
            d.style.left = centros[k].x + "px";
            d.style.top = centros[k].y + "px";
            tablero.appendChild(d);
        }
        $("saldo").textContent = fmt(S.saldo);
        $("apostado").textContent = fmt(total());
        const ocupado = S.girando || S.bloqueada, vacio = !S.apuestas.length;
        $("girar").disabled = ocupado || vacio;
        $("quitar").disabled = ocupado || vacio;
        $("limpiar").disabled = ocupado || vacio;
        $("repetir").disabled = ocupado || !S.ultima.length;
        $("reiniciar").hidden = conCuenta || S.girando || !(S.saldo < MINIMA && vacio);
        document.querySelectorAll(".boton-ficha").forEach(b => {
            b.disabled = ocupado;
            b.classList.toggle("sel", Number(b.dataset.v) === S.ficha);
        });
    }

    FICHAS.forEach(v => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "boton-ficha c" + v;
        b.dataset.v = v;
        b.textContent = fmt(v);
        b.setAttribute("aria-label", "Ficha de " + fmt(v));
        b.onclick = () => { S.ficha = v; dibujarPantalla(); };
        $("fichas").appendChild(b);
    });
    $("quitar").onclick = () => { if (!S.girando && S.apuestas.length) { S.saldo += S.apuestas.pop().monto; dibujarPantalla(); } };
    $("limpiar").onclick = () => { if (!S.girando) { S.saldo += total(); S.apuestas = []; mensaje(""); dibujarPantalla(); } };
    $("repetir").onclick = () => {
        if (S.girando || S.bloqueada) return;
        const necesario = S.ultima.reduce((a, p) => a + p.monto, 0);
        if (necesario > S.saldo) { mensaje("No alcanza el saldo para repetir la apuesta anterior."); return; }
        S.ultima.forEach(p => colocar(p.clave, p.monto));
    };
    $("reiniciar").onclick = () => { S.saldo = SALDO_DEMO; $("premio").textContent = "—"; mensaje("Saldo demo reiniciado."); dibujarPantalla(); };
    $("girar").onclick = girar;

    /* ---------- Rueda ---------- */
    const cv = $("rueda"), ctx = cv.getContext("2d"), C = 230, SL = TAU / 38, R_PISTA = 203, R_CASILLA = 172;
    const SERIF = '"Georgia","Times New Roman",serif';
    function dibujar(W, bola) {
        ctx.clearRect(0, 0, 460, 460);
        let g = ctx.createRadialGradient(C, C, 150, C, C, 226);
        g.addColorStop(0, "#5b3519"); g.addColorStop(1, "#2a160a");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, 226, 0, TAU); ctx.fill();
        ctx.strokeStyle = "#d5ad53"; ctx.lineWidth = 3; ctx.stroke();
        g = ctx.createRadialGradient(C, C, 186, C, C, 218);
        g.addColorStop(0, "#0b0b0d"); g.addColorStop(0.5, "#2b2b31"); g.addColorStop(1, "#111");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, 216, 0, TAU); ctx.fill();

        ctx.save(); ctx.translate(C, C); ctx.rotate(W);
        ORDEN.forEach((n, i) => {
            const a0 = i * SL - Math.PI / 2 - SL / 2, a1 = a0 + SL;
            ctx.beginPath(); ctx.arc(0, 0, 188, a0, a1); ctx.arc(0, 0, 118, a1, a0, true); ctx.closePath();
            ctx.fillStyle = { g: "#0f7a4a", r: "#b3202a", b: "#16161b" }[claseDe(n)]; ctx.fill();
            ctx.strokeStyle = "#e8c779"; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.save(); ctx.rotate(i * SL); ctx.translate(0, -150);
            ctx.fillStyle = "#fff"; ctx.font = "700 16px " + SERIF; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(etiqueta(n), 0, 0); ctx.restore();
        });
        g = ctx.createRadialGradient(0, 0, 10, 0, 0, 118);
        g.addColorStop(0, "#e8c779"); g.addColorStop(0.35, "#7a5326"); g.addColorStop(1, "#3d2411");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 116, 0, TAU); ctx.fill();
        ctx.strokeStyle = "#e8c779"; ctx.lineWidth = 5;
        for (let k = 0; k < 4; k++) {
            ctx.save(); ctx.rotate(k * Math.PI / 2);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -96); ctx.stroke();
            ctx.fillStyle = "#e8c779"; ctx.beginPath(); ctx.arc(0, -96, 7, 0, TAU); ctx.fill(); ctx.restore();
        }
        ctx.fillStyle = "#d5ad53"; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
        ctx.restore();

        if (bola) {
            const x = C + bola.r * Math.cos(bola.a), y = C + bola.r * Math.sin(bola.a);
            ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.beginPath(); ctx.arc(x + 2, y + 3, 7, 0, TAU); ctx.fill();
            g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
            g.addColorStop(0, "#fff"); g.addColorStop(1, "#bcbcc4");
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
        }
    }

    // La bola termina exactamente en el centro de la casilla del número recibido
    function animar(indice, alTerminar) {
        const W0 = S.angulo, Aw = TAU * (3 + Math.random() * 1.5), Wfin = W0 + Aw, B0 = Math.random() * TAU;
        const Bfin = Wfin + indice * SL - Math.PI / 2;
        const Ab = (((B0 - Bfin) % TAU) + TAU) % TAU + TAU * 7, T = 8500, t0 = performance.now();
        (function cuadro(ahora) {
            const p = Math.min(1, (ahora - t0) / T);
            const W = W0 + Aw * (1 - Math.pow(1 - p, 3)), B = B0 - Ab * (1 - Math.pow(1 - p, 2.6));
            let r = R_PISTA;
            if (p > 0.62) {
                const q = (p - 0.62) / 0.38;
                r = R_PISTA - (R_PISTA - R_CASILLA) * (q * q * (3 - 2 * q)) + Math.sin(q * 3 * Math.PI) * 5 * (1 - q);
            }
            dibujar(W, { a: B, r });
            if (p < 1) requestAnimationFrame(cuadro);
            else { S.angulo = W; alTerminar(); }
        })(t0);
    }

    /* ---------- Giro ---------- */
    async function girar() {
        if (S.girando || S.bloqueada) return;
        if (!S.apuestas.length) { mensaje("Coloca al menos una ficha en el tablero."); return; }
        S.girando = true;
        dibujarPantalla();
        $("resultado").innerHTML = '<div class="texto-suave">La bola está girando…</div>';
        mensaje("");

        let numero, servidor = null;
        try {
            if (conCuenta) {
                servidor = await solicitarPartida("/api/ruleta-americana/giro", {
                    apuestas: S.apuestas.map(p => ({ clave: p.clave, monto: p.monto }))
                });
                numero = servidor.numero;
            } else {
                numero = ORDEN[azar38()];
            }
        } catch (error) {
            S.girando = false;
            $("resultado").innerHTML = '<div class="texto-suave">Coloca tus fichas y pulsa Girar.</div>';
            mensaje(error.message);
            dibujarPantalla();
            return;
        }
        animar(ORDEN.indexOf(numero), () => terminar(numero, servidor));
    }

    function terminar(n, servidor) {
        const apostado = servidor ? servidor.apuesta : total();
        let premio = 0;
        if (servidor) {
            premio = servidor.pago;
            S.saldo = servidor.creditos;
        } else {
            S.apuestas.forEach(p => { if (zonas[p.clave].numeros.includes(n)) premio += p.monto * (zonas[p.clave].pago + 1); });
            S.saldo += premio;
        }
        S.ultima = S.apuestas.slice();
        S.apuestas = [];
        S.girando = false;
        S.giros++;

        const cero = esCero(n), nombres = ["primera", "segunda", "tercera"];
        $("resultado").innerHTML = `<div class="numero-grande ${claseDe(n)}">${etiqueta(n)}</div><ul class="detalle">
            <li><b>Color:</b> ${colorDe(n)}</li>
            <li><b>Paridad:</b> ${cero ? "especial (sin paridad)" : n % 2 ? "impar" : "par"}</li>
            <li><b>Docena:</b> ${cero ? "ninguna" : nombres[Math.floor((n - 1) / 12)]}</li>
            <li><b>Columna:</b> ${cero ? "ninguna" : nombres[n % 3 === 1 ? 0 : n % 3 === 2 ? 1 : 2]}</li></ul>`;

        const neto = premio - apostado;
        $("premio").textContent = premio > 0 ? "+" + fmt(premio) : "0";
        if (neto > 0) mensaje(`¡Ganaste ${fmt(neto)} créditos!`, "win");
        else if (premio > 0) mensaje(`Recuperaste ${fmt(premio)} de ${fmt(apostado)} apostados`, "lose");
        else mensaje(`Perdiste ${fmt(apostado)} créditos`, "lose");
        if (S.saldo < MINIMA) {
            mensaje(conCuenta ? "Te quedaste sin créditos." : "Te quedaste sin puntos demo.", "lose");
        }

        const cuerpo = $("historial");
        if (S.giros === 1) cuerpo.innerHTML = "";
        const fila = document.createElement("tr");
        fila.innerHTML = `<td>#${S.giros}</td><td><span class="num-badge ${claseDe(n)}">${etiqueta(n)}</span></td>
            <td>${colorDe(n)}</td><td class="${neto >= 0 ? "w" : "l"}">${neto >= 0 ? "+" : ""}${fmt(neto)}</td>`;
        cuerpo.prepend(fila);
        while (cuerpo.children.length > 15) cuerpo.lastChild.remove();

        dibujarPantalla();
        if (conCuenta) informarSaldo(S.saldo, true);
    }

    window.addEventListener("saldo-actualizado", e => {
        if (conCuenta && !S.girando) { S.saldo = e.detail.creditos - total(); dibujarPantalla(); }
    });

    /* ---------- Inicio ---------- */
    async function iniciar() {
        dibujar(0, null);
        construir();
        if (!conCuenta) {
            S.saldo = SALDO_DEMO;
            $("etiqueta-saldo").textContent = "Saldo demo";
            mensaje("Modo invitado: juegas con puntos de práctica, sin créditos ni historial.");
            dibujarPantalla();
            return;
        }
        S.bloqueada = true;
        dibujarPantalla();
        mensaje("Cargando cuenta...");
        try {
            const estado = await solicitarPartida("/api/partidas/actual");
            S.saldo = estado.creditos;
            if (estado.partida) {
                mensaje("Termina tu partida de " + estado.partida.juego + " antes de jugar a la ruleta.");
            } else {
                S.bloqueada = false;
                mensaje(S.saldo < MINIMA ? "No tienes créditos para jugar." : "Coloca tus fichas y pulsa Girar.");
            }
        } catch (error) {
            mensaje(error.message);
        }
        dibujarPantalla();
    }

    let temporizador;
    window.addEventListener("resize", () => { clearTimeout(temporizador); temporizador = setTimeout(construir, 150); });
    iniciar();
})();
