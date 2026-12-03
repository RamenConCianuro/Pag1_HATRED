const RECAMARAS = 6;
const PASO = 360 / RECAMARAS;
const MAX_SEGUROS = RECAMARAS - 1;

const conCuenta = Boolean(localStorage.getItem("token"));
let saldo = 0;
let saldoListo = false;
let juego = null;

const mesa = document.getElementById("mesa-ruleta");
const capa = document.getElementById("capa");
const mira = document.getElementById("mira");
const simbolo = document.getElementById("simbolo");
const mensaje = document.getElementById("mensaje");
const recamaras = document.querySelectorAll(".recamara");

function mostrarMensaje(texto) {
    mensaje.innerText = texto;
}

function azar(n) {
    return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}

function actualizarSaldo(nuevoSaldo) {
    saldo = nuevoSaldo;
    document.getElementById("saldo").innerText = saldo;
}

class RuletaRusa {
    #fase;
    #angulo;
    #recamaraBala;
    #posBala;
    #seguros;
    #mult;
    #partida;
    #frame;
    #ultimo;
    #ocupado;

    constructor() {
        this.reiniciar();
    }

    get fase() { return this.#fase; }

    #setFase(fase) {
        this.#fase = fase;
        mesa.dataset.fase = fase;
    }

    #bloquear(valor) {
        this.#ocupado = valor;
        document.getElementById("detener").disabled = valor;
        document.getElementById("disparar").disabled = valor;
        document.getElementById("desistir").disabled = valor;
    }

    #sinTransicion(elemento, valor) {
        elemento.style.transition = "none";
        elemento.style.transform = valor;
        elemento.offsetHeight;
        elemento.style.transition = "";
    }

    #actualizarPanel() {
        document.getElementById("multiplicador").innerText = "x" + this.#mult;
        const terminado = this.#fase === "fin" || this.#seguros >= MAX_SEGUROS;
        document.getElementById("siguiente").innerText = terminado ? "-" : "x" + (1 + 0.5 * (this.#seguros + 1));
    }

    reiniciar() {
        cancelAnimationFrame(this.#frame);
        this.#angulo = 0;
        this.#seguros = 0;
        this.#mult = 1;
        this.#recamaraBala = null;
        this.#posBala = null;
        this.#partida = null;
        this.#bloquear(false);
        capa.style.transform = "rotate(0deg)";
        this.#sinTransicion(mira, "rotate(0deg)");
        recamaras.forEach(r => r.classList.remove("con-bala"));
        simbolo.classList.remove("visible");
        this.#setFase("colocar");
        this.#actualizarPanel();
        if (conCuenta && !(saldoListo && saldo > 0)) {
            mostrarMensaje(saldoListo ? "No tienes créditos para jugar." : "No se pudo cargar tu cuenta.");
        } else {
            mostrarMensaje(!conCuenta
                ? "Modo invitado: juegas sin créditos. Elige la recámara donde irá la bala."
                : "Elige la recámara donde irá la bala.");
        }
    }

    async colocar(pos) {
        if (this.#fase !== "colocar" || this.#ocupado) return;
        if (conCuenta && !saldoListo) return;
        this.#bloquear(true);
        try {
            if (conCuenta) {
                const estado = await solicitarPartida("/api/partidas", { juego: "Ruleta Rusa" });
                this.#partida = estado.partida;
                informarSaldo(estado.creditos);
                actualizarSaldo(this.#partida.saldoProvisional);
                if (this.#partida.fase !== "girando") {
                    this.retomar(estado);
                    return;
                }
            }

            this.#recamaraBala = pos;
            recamaras[pos].classList.add("con-bala");
            this.#setFase("colocando");
            mostrarMensaje("Bala colocada. Se oculta y el cilindro empieza a girar...");
            setTimeout(() => this.#girar(), 900);
        } catch (error) {
            mostrarMensaje(error.message);
        } finally {
            this.#bloquear(false);
        }
    }

    retomar(estado) {
        this.#partida = estado.partida;
        this.#seguros = this.#partida.seguros;
        this.#mult = 1 + 0.5 * this.#seguros;
        actualizarSaldo(this.#partida.saldoProvisional);
        this.#actualizarPanel();
        if (this.#partida.fase === "girando") {
            this.#girar();
        } else {
            this.#setFase("disparos");
            mira.style.transform = `rotate(${this.#seguros * PASO}deg)`;
            mostrarMensaje("Ronda retomada. ¿Disparas o desistes?");
        }
    }

    #girar() {
        this.#setFase("girando");
        mostrarMensaje("¡El cilindro gira! Presiona Detener cuando quieras.");
        this.#ultimo = performance.now();
        const vuelta = (t) => {
            this.#angulo = (this.#angulo + Math.max(0, t - this.#ultimo) * 1.4) % 360;
            this.#ultimo = t;
            capa.style.transform = `rotate(${this.#angulo}deg)`;
            this.#frame = requestAnimationFrame(vuelta);
        };
        this.#frame = requestAnimationFrame(vuelta);
    }

    detener() {
        if (this.#fase !== "girando" || this.#ocupado) return;
        if (conCuenta) {
            this.turno("detener");
            return;
        }
        const giro = azar(RECAMARAS);
        this.#posBala = (this.#recamaraBala + giro) % RECAMARAS;
        this.#frenar(giro);
    }

    #frenar(giro) {
        cancelAnimationFrame(this.#frame);
        this.#angulo = giro * PASO;
        capa.style.transform = `rotate(${this.#angulo}deg)`;
        this.#setFase("disparos");
        mesa.classList.add("freno");
        setTimeout(() => mesa.classList.remove("freno"), 250);
        mostrarMensaje("El cilindro se detuvo. ¿Disparas o desistes?");
    }

    disparar() {
        if (this.#fase !== "disparos" || this.#ocupado) return;
        if (conCuenta) {
            this.turno("disparar");
        } else if (this.#seguros === this.#posBala) {
            this.#perder();
        } else {
            this.#seguros++;
            this.#recamaraVacia();
        }
    }

    desistir() {
        if (this.#fase !== "disparos" || this.#ocupado) return;
        if (conCuenta) {
            this.turno("desistir");
        } else {
            this.reiniciar();
            mostrarMensaje("Desististe. Coloca la bala para otra ronda.");
        }
    }

    async turno(accion) {
        this.#bloquear(true);
        try {
            const estado = await solicitarPartida("/api/partidas/accion", {
                id: this.#partida.id,
                turno: this.#partida.turno,
                accion
            });
            const anterior = this.#seguros;
            this.#partida = estado.partida;
            this.#seguros = this.#partida.seguros;

            if (this.#partida.resultado) {
                informarSaldo(estado.creditos, true);
                actualizarSaldo(estado.creditos);

                if (this.#partida.resultado === "perder") {
                    this.#mostrarBala(this.#seguros);
                    this.#perder();
                } else if (this.#seguros === MAX_SEGUROS) {
                    this.#recamaraVacia();
                } else {
                    this.reiniciar();
                    mostrarMensaje(`Desististe y conservas ${saldo} créditos. Coloca la bala para otra ronda.`);
                }
                return;
            }

            if (this.#fase === "girando" && this.#partida.fase === "disparos") {
                this.#frenar(azar(RECAMARAS));
            }
            actualizarSaldo(this.#partida.saldoProvisional);
            if (anterior !== this.#seguros) {
                this.#recamaraVacia();
            } else {
                this.#bloquear(false);
            }
        } catch (error) {
            mostrarMensaje(error.message);
            this.#bloquear(false);
        }
    }

    #recamaraVacia() {
        this.#bloquear(true);
        this.#mult = 1 + 0.5 * this.#seguros;
        this.#actualizarPanel();
        mostrarMensaje(conCuenta
            ? `¡Recámara vacía! Puedes conservar ${saldo} créditos (x${this.#mult}).`
            : `¡Recámara vacía! Multiplicador x${this.#mult}.`);

        this.#mostrarSimbolo("Imagenes/simbolo_dinero.png", 900, () => {
            if (this.#seguros === MAX_SEGUROS) {
                if (conCuenta) this.#mostrarBala(MAX_SEGUROS);
                this.#setFase("fin");
                this.#actualizarPanel();
                mostrarMensaje(`¡Sobreviviste a las ${MAX_SEGUROS} recámaras vacías! La ronda termina.`);
            } else {
                mira.style.transform = `rotate(${this.#seguros * PASO}deg)`;
            }
            this.#bloquear(false);
        });
    }

    #mostrarBala(posicion) {
        const recamara = this.#recamaraBala ?? 0;
        recamaras[recamara].classList.add("con-bala");
        const giro = (posicion - recamara + RECAMARAS) % RECAMARAS;
        capa.style.transform = `rotate(${giro * PASO}deg)`;
        mira.style.transform = `rotate(${Math.min(posicion, MAX_SEGUROS - 1) * PASO}deg)`;
    }

    #perder() {
        this.#mult = 0;
        this.#mostrarSimbolo("Imagenes/calavera.png", 0);
        this.#setFase("fin");
        this.#actualizarPanel();
        this.#bloquear(false);
        mostrarMensaje("¡Bang! La bala estaba en esa recámara. Multiplicador x0: perdiste todo.");
    }

    #mostrarSimbolo(ruta, ms, despues) {
        simbolo.src = ruta;
        simbolo.classList.remove("visible");
        simbolo.offsetHeight;
        simbolo.classList.add("visible");
        if (ms > 0) {
            setTimeout(() => {
                simbolo.classList.remove("visible");
                if (despues) despues();
            }, ms);
        }
    }
}

recamaras.forEach(r => r.addEventListener("click", () => { if (juego) juego.colocar(Number(r.dataset.pos)); }));
document.getElementById("detener").addEventListener("click", () => { if (juego) juego.detener(); });
document.getElementById("disparar").addEventListener("click", () => { if (juego) juego.disparar(); });
document.getElementById("desistir").addEventListener("click", () => { if (juego) juego.desistir(); });
document.getElementById("reiniciar").addEventListener("click", () => { if (juego) juego.reiniciar(); });

window.addEventListener("saldo-actualizado", evento => {
    if (conCuenta && juego && (juego.fase === "colocar" || juego.fase === "fin")) {
        actualizarSaldo(evento.detail.creditos);
    }
});

async function cargarRonda() {
    if (!conCuenta) {
        juego = new RuletaRusa();
        return;
    }

    mostrarMensaje("Cargando cuenta...");
    try {
        const estado = await solicitarPartida("/api/partidas/actual");
        saldoListo = true;
        actualizarSaldo(estado.creditos);
        juego = new RuletaRusa();
        if (estado.partida?.juego === "Ruleta Rusa") {
            juego.retomar(estado);
        } else if (estado.partida) {
            mostrarMensaje("Termina la partida de Super 21 antes de comenzar otra.");
        }
    } catch (error) {
        mostrarMensaje(error.message);
    }
}

cargarRonda();
