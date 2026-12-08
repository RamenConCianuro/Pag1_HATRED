/* Ruleta Americana: modo cuenta (créditos y resultado desde la API) y modo invitado (puntos demo locales). */
(function () {
    const TAU = Math.PI * 2;
    const conCuenta = Boolean(localStorage.getItem("token"));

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
        if (conCuenta && S.saldo - total() < monto) { mensaje("Saldo insuficiente para esa ficha."); return; }
        
        S.apuestas.push({ clave, monto });
        mensaje("");
        dibujarPantalla();
    }
    function quitar(clave) {
        if (S.girando) return;
        for (let i = S.apuestas.length - 1; i >= 0; i--) {
            if (S.apuestas[i].clave === clave) {  S.apuestas.splice(i, 1); break; }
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
        $("saldo").textContent = fmt(Math.max(0,S.saldo - (S.girando || S.bloqueada ? 0 : total())));
        $("apostado").textContent = fmt(total());
        const ocupado = S.girando || S.bloqueada, vacio = !S.apuestas.length;
        $("girar").disabled = ocupado || vacio;
        $("quitar").disabled = ocupado || vacio;
        $("limpiar").disabled = ocupado || vacio;
        $("repetir").disabled = ocupado || !S.ultima.length;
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
    $("quitar").onclick = () => { if (!S.girando && S.apuestas.length) { const ficha = S.apuestas.pop();  dibujarPantalla(); } };
    $("limpiar").onclick = () => { if (!S.girando) {  S.apuestas = []; mensaje(""); dibujarPantalla(); } };
    $("repetir").onclick = () => {
        if (S.girando || S.bloqueada) return;
        const necesario = S.ultima.reduce((a, p) => a + p.monto, 0);
        if (conCuenta && necesario > S.saldo - total()) { mensaje("No alcanza el saldo para repetir la apuesta anterior."); return; }
        S.ultima.forEach(p => colocar(p.clave, p.monto));
    };
    $("girar").onclick = girar;

    /* ---------- Rueda ---------- */
    const cv = $("rueda"), ctx = cv.getContext("2d"), C = 230, SL = TAU / 38;
    const rotor = $("rotor-ruleta"), rc = rotor.getContext("2d");
    const orbita = $("orbita-bola"), esfera = $("bola-ruleta");
    const R_PISTA = 203, R_CASILLA = 172;
    const SERIF = '"Georgia","Times New Roman",serif';

    // Dibujamos las dos piezas una sola vez. El navegador mueve la textura
    // completa del rotor, sin tener que redibujar los 38 números por cuadro.
    function prepararRueda() {
        let g = ctx.createRadialGradient(C, C, 150, C, C, 226);
        g.addColorStop(0, "#5b3519"); g.addColorStop(1, "#2a160a");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, 226, 0, TAU); ctx.fill();
        ctx.strokeStyle = "#d5ad53"; ctx.lineWidth = 3; ctx.stroke();
        g = ctx.createRadialGradient(C, C, 186, C, C, 218);
        g.addColorStop(0, "#0b0b0d"); g.addColorStop(.5, "#35353d"); g.addColorStop(1, "#111");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, 216, 0, TAU); ctx.fill();
        ctx.strokeStyle = "#a98946"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(C, C, 192, 0, TAU); ctx.stroke();
        // Los pequeños topes dorados pertenecen a la pista fija.
        for (let i = 0; i < 8; i++) {
            ctx.save(); ctx.translate(C, C); ctx.rotate(i * TAU / 8);
            ctx.fillStyle = "#bca16c"; ctx.beginPath();
            ctx.moveTo(0, -193); ctx.lineTo(5, -198); ctx.lineTo(0, -203); ctx.lineTo(-5, -198);
            ctx.closePath(); ctx.fill(); ctx.restore();
        }

        rc.save(); rc.translate(C, C);
        ORDEN.forEach((n, i) => {
            const a0 = i * SL - Math.PI / 2 - SL / 2, a1 = a0 + SL;
            rc.beginPath(); rc.arc(0, 0, 188, a0, a1); rc.arc(0, 0, 118, a1, a0, true); rc.closePath();
            rc.fillStyle = { g: "#0f7a4a", r: "#b3202a", b: "#16161b" }[claseDe(n)]; rc.fill();
            rc.strokeStyle = "#e8c779"; rc.lineWidth = 1.5; rc.stroke();
            rc.save(); rc.rotate(i * SL); rc.translate(0, -150);
            rc.fillStyle = "#fff"; rc.font = "700 16px " + SERIF; rc.textAlign = "center"; rc.textBaseline = "middle";
            rc.fillText(etiqueta(n), 0, 0); rc.restore();
        });
        g = rc.createRadialGradient(0, 0, 10, 0, 0, 118);
        g.addColorStop(0, "#e8c779"); g.addColorStop(.35, "#7a5326"); g.addColorStop(1, "#3d2411");
        rc.fillStyle = g; rc.beginPath(); rc.arc(0, 0, 118, 0, TAU); rc.fill();
        // Un brazo más largo y claro evita que la simetría oculte el giro rápido.
        for (let k = 0; k < 3; k++) {
            rc.save(); rc.rotate(k * TAU / 3);
            const largo = k === 0 ? 103 : 77;
            rc.strokeStyle = k === 0 ? "#fff0b0" : "#c89b4e";
            rc.lineWidth = k === 0 ? 11 : 7; rc.lineCap = "round";
            rc.beginPath(); rc.moveTo(0, 0); rc.lineTo(0, -largo); rc.stroke();
            rc.fillStyle = rc.strokeStyle; rc.beginPath(); rc.arc(0, -largo, k === 0 ? 12 : 8, 0, TAU); rc.fill();
            rc.restore();
        }
        rc.fillStyle = "#d5ad53"; rc.beginPath(); rc.arc(0, 0, 14, 0, TAU); rc.fill();
        rc.restore();
    }

    function dibujar(W, bola) {
        rotor.style.transform = `rotate(${W % TAU}rad)`;
        orbita.style.visibility = bola ? "visible" : "hidden";
        if (bola) {
            orbita.style.transform = `rotate(${(bola.a + Math.PI / 2) % TAU}rad)`;
            esfera.style.top = (50 - 100 * bola.r / 460) + "%";
        }
    }

    // Velocidad constante al principio, después frenado continuo hasta cero.
    function avance(p, inicioFreno) {
        const q = Math.max(0, (p - inicioFreno) / (1 - inicioFreno));
        return (p - (1 - inicioFreno) * q * q / 2) / ((1 + inicioFreno) / 2);
    }

    function animar(indice, alTerminar) {
        // Giro completo cuando el jugador pulsa Girar. No se sustituye por
        // el antiguo modo automático de apenas 0,2 vueltas.
        const T = 3000;
        const W0 = S.angulo, Aw = TAU * (7.5 + Math.random() * .5) * T / 9300;
        const Wfin = W0 + Aw, B0 = Math.random() * TAU;
        const Bfin = Wfin + indice * SL - Math.PI / 2;
        // Conserva la velocidad anterior y ajusta las vueltas para caer en el número correcto.
        const resto = ((B0 - Bfin) % TAU + TAU) % TAU;
        const vueltas = Math.round((10.5 * T / 9300) - resto / TAU);
        const Ab = resto + TAU * vueltas;
        const t0 = performance.now();
        let pasoAnterior = null, ultimoSonido = -Infinity;

        function cuadro(ahora) {
            const p = Math.min(1, Math.max(0, (ahora - t0) / T));
            const W = W0 + Aw * avance(p, .45);
            const B = B0 - Ab * avance(p, .38);
            let r = R_PISTA;
            if (p > .68) {
                const q = (p - .68) / .32;
                r = R_PISTA - (R_PISTA - R_CASILLA) * (q * q * (3 - 2 * q))
                    + Math.sin(q * 7 * Math.PI) * 7 * (1 - q);
            }
            const paso = Math.floor((B - W) / SL);
            if (paso !== pasoAnterior && ahora - ultimoSonido >= 65) {
                Mesa.tocar("bola"); ultimoSonido = ahora; pasoAnterior = paso;
            }
            dibujar(W, { a: B, r });
            if (p < 1) requestAnimationFrame(cuadro);
            else { S.angulo = Wfin % TAU; alTerminar(); }
        }
        requestAnimationFrame(cuadro);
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
                await operarRuleta({
                    apuestas: Object.entries(S.apuestas.reduce((sumas, ficha) => {
                        sumas[ficha.clave] = (sumas[ficha.clave] || 0) + ficha.monto;
                        return sumas;
                    }, {})).map(([clave, monto]) => ({ clave, monto }))
                });
                return;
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

    function terminar(n, servidor, operacion) {
        if (operacion && Array.from($("historial").rows).some(f => f.dataset.operacion === operacion)) return;
        const apostado = servidor ? servidor.apuesta : total();
        let premio = 0;
        if (servidor) {
            premio = servidor.pagoAcreditado;
        } else {
            S.apuestas.forEach(p => { if (zonas[p.clave].numeros.includes(n)) premio += p.monto * (zonas[p.clave].pago + 1); });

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
        $("premio").textContent = fmt(conCuenta ? premio : Math.max(0, neto));
        if (neto > 0) mensaje(`¡Ganaste ${fmt(neto)} créditos!`, "win");
        else if (premio > 0) mensaje(`Recuperaste ${fmt(premio)} de ${fmt(apostado)} apostados`, "lose");
        else mensaje(`Perdiste ${fmt(apostado)} créditos`, "lose");
        if (!conCuenta) mensaje("Ganancia de práctica: " + fmt(Math.max(0, neto)) + " puntos.", neto > 0 ? "win" : "");
        if (servidor && premio < servidor.pago) mensaje("Premio acreditado: " + fmt(premio) + ". Se alcanzó el saldo máximo.", "win");

        const cuerpo = $("historial");
        if (S.giros === 1) cuerpo.innerHTML = "";
        const fila = document.createElement("tr");
        if (operacion) fila.dataset.operacion = operacion;
        fila.innerHTML = `<td>#${S.giros}</td><td><span class="num-badge ${claseDe(n)}">${etiqueta(n)}</span></td>
            <td>${colorDe(n)}</td><td class="${neto >= 0 ? "w" : "l"}">${!conCuenta && neto < 0 ? "Derrota · 0 puntos" : (neto > 0 ? "+" : "") + fmt(neto)}</td>`;
        cuerpo.prepend(fila);
        while (cuerpo.children.length > 15) cuerpo.lastChild.remove();

        dibujarPantalla();
    }

    window.addEventListener("saldo-actualizado", e => {
        if (conCuenta) { S.saldo = e.detail.creditos; dibujarPantalla(); }
    });

    /* ---------- Inicio ---------- */
    async function iniciar() {
        prepararRueda();
        dibujar(0, null);
        construir();
        if (!conCuenta) {

            $("etiqueta-saldo").textContent = "Saldo demo";
            mensaje("Práctica libre. Coloca tus fichas y gira.");
            dibujarPantalla();
            return;
        }
        operarRuleta = mesaPersistente("/api/ruleta-americana/giro", $("mensaje"), () => {
            S.bloqueada = true;
            dibujarPantalla();
        }, async (r,ap,conAnimacion) => {
            S.apuestas = ap.apuestas;
            S.girando = true;
            const indice = ORDEN.indexOf(r.numero);
            if (conAnimacion) await new Promise(fin => animar(indice, fin));
            else dibujar(S.angulo, {a:S.angulo + indice * SL - Math.PI / 2, r:R_CASILLA});
            terminar(r.numero,r,ap.operacion);
        }, (estado,aviso,hubo) => {
            S.apuestas = []; S.girando = false;
            S.saldo = estado.creditos;
            S.bloqueada = Boolean(estado.partida);
            if (estado.partida) mensaje("Termina tu partida de "+estado.partida.juego+".");
            else if (aviso || !hubo) mensaje(aviso || "Coloca tus fichas y pulsa Girar.");
            if (aviso) $("resultado").textContent = aviso;
            if (!estado.partida && !aviso && hubo && S.saldo < MINIMA) mensaje("Te quedaste sin créditos.", "lose");
            dibujarPantalla();
        }, estado => {
            const anterior = S.bloqueada;
            S.bloqueada = Boolean(estado.partida);
            if (estado.partida) mensaje("Termina tu partida de "+estado.partida.juego+".");
            else if (anterior) mensaje("Coloca tus fichas y pulsa Girar.");
            dibujarPantalla();
        });
        await operarRuleta();
    }

    let operarRuleta;
    let temporizador;
    window.addEventListener("resize", () => { clearTimeout(temporizador); temporizador = setTimeout(construir, 150); });
    iniciar();
})();
