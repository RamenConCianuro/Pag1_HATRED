let saldo = 0;
let partida = null;
let ocupada = false;

const formulario = document.getElementById("form-apuesta");
const botonApostar = formulario.querySelector("button");
const monto = document.getElementById("monto-apuesta");
const errorApuesta = document.getElementById("error-apuesta");
const resultado = document.getElementById("resultadoss");
const pedir = document.getElementById("pedir");
const plantar = document.getElementById("plantar");

<<<<<<< Updated upstream
    try {
        if (idCuenta === null) throw new Error("No hay una sesión iniciada");

        let cuenta = null;
        const datosGuardados = localStorage.getItem("cuenta_activa");
        if (datosGuardados) {
            const datos = JSON.parse(datosGuardados);
            if (String(datos.id) === String(idCuenta)) cuenta = datos;
        }

        if (!cuenta) {
            let respuesta = await fetch("Json/Cuentas.json");
            if (!respuesta.ok) respuesta = await fetch("Cuentas.json");
            if (!respuesta.ok) throw new Error("No se encontró Cuentas.json");
            const cuentas = await respuesta.json();
            cuenta = cuentas.find(c => String(c.id) === String(idCuenta));
            if (cuenta) localStorage.setItem("cuenta_activa", JSON.stringify(cuenta));
        }
        if (!cuenta) throw new Error("La sesión no corresponde a una cuenta");

        const guardado = localStorage.getItem("creditos_" + idCuenta);
        saldo = guardado === null ? Number(cuenta.creditos) : Number(guardado);
        if (!Number.isFinite(saldo) || saldo < 0 || saldo > LIMITE) {
            throw new Error("El saldo guardado no es válido");
        }

        actualizarSaldo();
        mensaje.innerText = "";
        boton.disabled = false;
    } catch (error) {
        mensaje.innerText = error.message;
        console.error("Error al cargar la cuenta:", error);
    }
}

function actualizarSaldo() {
=======
function mostrarSaldo(creditos) {
    saldo = creditos;
>>>>>>> Stashed changes
    document.getElementById("saldo").innerText = saldo;
    document.getElementById("saldo-final").innerText = saldo;
}

function mostrarCartas(id, cartas) {
    const mano = document.getElementById(id);
    mano.innerHTML = "";
    for (const carta of cartas) {
        const imagen = document.createElement("img");
        imagen.src = "Imagenes/cards/" + carta + ".png";
        mano.append(imagen);
    }
}

function mostrarPartida(estado) {
    partida = estado.partida;
    mostrarSaldo(estado.creditos);
    if (!partida) return;

    mostrarCartas("dealer-cards", partida.dealer);
    mostrarCartas("player-cards", partida.jugador);
    document.getElementById("dealer-sum").innerText = partida.puntosDealer ?? "";
    document.getElementById("player-sum").innerText = partida.puntosJugador;

    const terminada = partida.resultado !== null;
    document.documentElement.classList.toggle("en-partida", !terminada);
    document.documentElement.classList.toggle("partida-terminada", terminada);
    const textos = { ganar: "¡Ganaste!", empatar: "¡Empate!", perder: "¡Perdiste!" };
    resultado.innerText = terminada ? textos[partida.resultado] : "";
    resultado.style.display = terminada ? "block" : "none";
    informarSaldo(saldo, terminada);
}

async function cargarPartida() {
    botonApostar.disabled = true;
    errorApuesta.innerText = "Cargando cuenta...";
    try {
        const estado = await solicitarPartida("/api/partidas/actual");
        mostrarSaldo(estado.creditos);
        if (estado.partida?.juego === "Super 21") mostrarPartida(estado);
        errorApuesta.innerText = estado.partida?.juego === "Ruleta Rusa"
            ? "Termina la ronda pendiente en Ruleta Rusa para poder apostar." : "";
    } catch (error) {
        errorApuesta.innerText = error.message;
    } finally {
        botonApostar.disabled = false;
    }
}

async function apostar(evento) {
    evento.preventDefault();
    if (ocupada || partida || botonApostar.disabled) return;

    const apuesta = Number(monto.value);
    if (!Number.isInteger(apuesta) || apuesta < 1 || apuesta > 10000) {
        errorApuesta.innerText = "Ingresa una apuesta entera entre 1 y 10000.";
        return;
    }

<<<<<<< Updated upstream
function terminarPartida(resultado) {
    if (resultado === "ganar") saldo += apuesta * 1.5;
    if (resultado === "empatar") saldo += apuesta;
    saldo = Math.min(LIMITE, saldo);
    // Permitir medios créditos cuando la apuesta es impar
    saldo = Math.round(saldo * 100) / 100;
    guardarSaldo();
    document.getElementById("pedir").disabled = true;
    document.getElementById("plantar").disabled = true;
    document.documentElement.classList.remove("en-partida");
    document.documentElement.classList.add("partida-terminada");
    const textos = {ganar:"¡Ganaste!", empatar:"¡Empate!", perder:"¡Perdiste!"};
    let cuadro = document.getElementById("resultadoss");
    cuadro.innerText = textos[resultado];
    cuadro.style.display = "block";
    apuesta = 0;
=======
    ocupada = true;
    botonApostar.disabled = true;
    errorApuesta.innerText = "Enviando apuesta...";
    try {
        const estado = await solicitarPartida("/api/partidas", { juego: "Super 21", apuesta });
        errorApuesta.innerText = "";
        mostrarPartida(estado);
    } catch (error) {
        errorApuesta.innerText = error.message;
    } finally {
        ocupada = false;
        botonApostar.disabled = false;
    }
>>>>>>> Stashed changes
}

async function jugarTurno(accion) {
    if (ocupada || !partida || partida.resultado) return;

    ocupada = true;
    pedir.disabled = true;
    plantar.disabled = true;
    resultado.innerText = "Esperando respuesta...";
    resultado.style.display = "block";
    try {
        const estado = await solicitarPartida("/api/partidas/accion", {
            id: partida.id,
            turno: partida.turno,
            accion
        });
        mostrarPartida(estado);
    } catch (error) {
        resultado.innerText = error.message;
    } finally {
        ocupada = false;
        pedir.disabled = Boolean(partida.resultado);
        plantar.disabled = Boolean(partida.resultado);
    }
}

formulario.addEventListener("submit", apostar);
pedir.addEventListener("click", () => jugarTurno("pedir"));
plantar.addEventListener("click", () => jugarTurno("plantar"));
document.getElementById("otra-partida").addEventListener("click", () => {
    document.documentElement.classList.remove("partida-terminada");
    pedir.disabled = false;
    plantar.disabled = false;
    monto.value = "";
    partida = null;
});

window.addEventListener("saldo-actualizado", evento => {
    if (!partida || partida.resultado) mostrarSaldo(evento.detail.creditos);
});

cargarPartida();
