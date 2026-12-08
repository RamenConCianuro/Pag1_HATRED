const sesionMesa = { cuenta: localStorage.getItem("sesion"), token: localStorage.getItem("token") };
let revisionSaldo = 0, secuenciaLectura = 0, ultimaLecturaSaldo = 0;
let saldoConfirmado = null, revisionServidor = -1, revisionAnunciada = -1;
function revisionValida(n) { return Number.isSafeInteger(n) && n >= 0; }
function aceptarSaldoServidor(estado, finalizada = false) {
    if (!mismaSesion() || saliendoDeCuenta || !Number.isFinite(estado.creditos) ||
        !revisionValida(estado.revisionMesa) || estado.revisionMesa < Math.max(revisionServidor, revisionAnunciada)) return false;
    revisionServidor = estado.revisionMesa;
    publicarSaldo(estado.creditos, finalizada);
    return true;
}
function iniciarLecturaSaldo() {
    return {revision:revisionSaldo, orden:++secuenciaLectura};
}
function aplicarLecturaSaldo(lectura, estado, finalizada = false) {
    if (lectura.revision !== revisionSaldo || lectura.orden < ultimaLecturaSaldo) return false;
    if (!aceptarSaldoServidor(estado, finalizada)) return false;
    ultimaLecturaSaldo = lectura.orden;
    return true;
}
function publicarSaldo(creditos, finalizada) {
    saldoConfirmado = creditos;
    window.dispatchEvent(new CustomEvent("saldo-actualizado", {detail:{creditos, finalizada}}));
}
function notificarCambioMesa(revision) {
    exigirSesionMesa();
    revisionSaldo++;
    if (revisionValida(revision)) revisionAnunciada = Math.max(revisionAnunciada, revision);
    if (sesionMesa.token) localStorage.setItem("saldo-modificado:" + sesionMesa.cuenta,
        JSON.stringify({revision, aviso: String(Date.now()) + Math.random()}));
}
async function consultarEstadoMesa(finalizada = false, publicarEstado = false) {
    // Una respuesta iniciada antes de un cambio confirmado no habilita la mesa.
    for (let i = 0; i < 4; i++) {
        const lectura = iniciarLecturaSaldo();
        const estado = await solicitarPartida("/api/partidas/actual");
        if (aplicarLecturaSaldo(lectura, estado, finalizada)) {
            if (publicarEstado && mismaSesion() && !saliendoDeCuenta)
                window.dispatchEvent(new CustomEvent("mesa-actualizada", {detail:estado}));
            return estado;
        }
    }
    throw new Error("Saldo y partida pendientes de sincronización.");
}
let saliendoDeCuenta = false;
function mismaSesion() {
    return sesionMesa.cuenta === localStorage.getItem("sesion") && sesionMesa.token === localStorage.getItem("token");
}
function actualizarSesionMesa() {
    if (saliendoDeCuenta) return false;
    if (mismaSesion()) return true;
    document.documentElement.inert = true;
    location.reload();
    return false;
}
function exigirSesionMesa() {
    if (!actualizarSesionMesa()) throw new Error("La sesión cambió. Actualizando la mesa.");
}
async function refrescarSaldoMesa() {
    if (!actualizarSesionMesa() || !sesionMesa.token) return;
    try {
        await consultarEstadoMesa(false, true);
    } catch { /* No cambiar el bloqueo sin confirmación del servidor. */ }
}
window.addEventListener("storage", e => {
    if (!actualizarSesionMesa()) return;
    if (e.key === "saldo-modificado:" + sesionMesa.cuenta) {
        revisionSaldo++;
        try {
            const revision = JSON.parse(e.newValue)?.revision;
            if (revisionValida(revision)) revisionAnunciada = Math.max(revisionAnunciada, revision);
        } catch { /* Aviso de una versión anterior. */ }
        refrescarSaldoMesa();
    }
});
for (const evento of ["focus","online","pageshow"]) window.addEventListener(evento, refrescarSaldoMesa);

async function solicitarPartida(ruta, datos) {
    exigirSesionMesa();
    const token = sesionMesa.token;
    if (!token) throw new Error("Debes iniciar sesión para jugar con créditos.");

    const opciones = { cache:"no-store", signal:AbortSignal.timeout(12000), headers: { "Authorization": "Bearer " + token } };
    if (datos !== undefined) {
        opciones.method = "POST";
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(datos);
    }
    const respuesta = await fetch(ruta, opciones);
    exigirSesionMesa();
    if (respuesta.status === 401 && localStorage.getItem("token") === token) {
        saliendoDeCuenta = true;
        localStorage.removeItem("token");
        localStorage.removeItem("sesion");
        localStorage.removeItem("cuenta_activa");
        window.location.replace("Login.html");
        throw new Error("La sesión ha vencido.");
    }

    const estado = await respuesta.json();
    exigirSesionMesa();
    if (!respuesta.ok) {
        throw Object.assign(new Error(estado.mensaje || "No se pudo conectar con la API."), {status:respuesta.status, definitiva:estado.sinCargo === true, conflicto:estado.codigo === "operacion_distinta"});
    }
    return estado;
}

function informarSaldo(estado, finalizada = false) {
    exigirSesionMesa();
    notificarCambioMesa(estado.revisionMesa);
    const aceptado = aceptarSaldoServidor(estado, finalizada);
    if (!aceptado) refrescarSaldoMesa();
    return aceptado;
}
// Una respuesta de una acción también puede llegar después de un estado más reciente.
function confirmarEstadoOperacion(estado) {
    if (!informarSaldo(estado, Boolean(estado.partida?.resultado)))
        throw new Error("La partida cambió. Actualizando la mesa.");
}
function mismaPartida(a, b) {
    return Boolean(a && b && a.id === b.id && a.turno === b.turno && a.resultado === b.resultado);
}

// Una entrada por operación impide que dos pestañas sobrescriban sus apuestas.
function mesaPersistente(ruta, elemento, bloquear, presentar, lista, sincronizarBloqueo) {
    const cuenta = localStorage.getItem("sesion");
    const prefijo = "apuesta:" + cuenta + ":" + ruta;
    const boton = document.createElement("button");
    boton.className = "btn btn-outline-dorado";
    boton.textContent = "Consultar operación";
    boton.hidden = true;
    const reenviar = document.createElement("button");
    reenviar.className = boton.className;
    reenviar.textContent = "Reintentar apuesta";
    reenviar.hidden = true;
    elemento.after(boton, reenviar);
    let ocupado = false, intentos = 0, reloj;

    function comprobarCuenta() {
        exigirSesionMesa();
        if (!cuenta || localStorage.getItem("sesion") !== cuenta || !localStorage.getItem("token"))
            throw new Error("La sesión cambió. Vuelve a abrir la mesa.");
    }
    function claves() {
        return Object.keys(localStorage).filter(k => k.startsWith(prefijo + ":"));
    }
    async function ejecutar(datos, autorizarReenvio = false) {
        if (ocupado) return;
        ocupado = true;
        clearTimeout(reloj);
        boton.hidden = reenviar.hidden = true;
        bloquear(true);
        const trabajar = async () => {
            comprobarCuenta();
            const antigua = sessionStorage.getItem(prefijo);
            if (antigua) {
                const ap = JSON.parse(antigua);
                localStorage.setItem(prefijo + ":" + ap.operacion, antigua);
                sessionStorage.removeItem(prefijo);
            }
            const pendientes = claves();
            let nuevaClave = null;
            if (datos && !pendientes.length) {
                const operacion = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,"0")).join("");
                const clave = prefijo + ":" + operacion;
                localStorage.setItem(clave, JSON.stringify({...datos,operacion}));
                pendientes.push(clave);
                nuevaClave = clave;
            }
            let aviso = "";
            for (const clave of pendientes) {
                comprobarCuenta();
                const guardado = localStorage.getItem(clave);
                if (!guardado) continue;
                let entrada;
                try { entrada = JSON.parse(guardado); } catch { entrada = null; }
                const operacion = clave.slice(prefijo.length + 1);
                const ap = entrada?.solicitud || entrada;
                const consultar = () => solicitarPartida("/api/operaciones/" + encodeURIComponent(operacion));
                if (!ap || ap.operacion !== operacion) {
                    const recibo = await consultar();
                    if (!recibo.liquidada) throw Object.assign(new Error("Pendiente dañado sin liquidación confirmada. Revisa el historial y vuelve a consultar."), {manual:true});
                    aviso = "Operación recuperada en el historial. Apuesta: " + recibo.respuesta.apuesta + ".";
                    localStorage.removeItem(clave);
                    continue;
                }
                let respuesta = null;
                const animar = !entrada.recibo;
                let enviar = clave === nuevaClave;
                if (!enviar) {
                    const recibo = await consultar();
                    if (recibo.liquidada) respuesta = recibo.respuesta;
                    else if (!entrada.recibo && autorizarReenvio && window.confirm("La operación no tiene recibo confirmado. ¿Reenviar exactamente la apuesta original?")) enviar = true;
                    else throw Object.assign(new Error("Operación pendiente sin recibo confirmado. Consulta de nuevo o autoriza el reenvío de la apuesta original."), {manual:true});
                }
                if (enviar) {
                    try { respuesta = await solicitarPartida(ruta, ap); }
                    catch (e) {
                        if (e.conflicto || (!e.definitiva && e.status === 400)) {
                            const recibo = await consultar();
                            if (!recibo.liquidada) throw Object.assign(e, {manual:true});
                            aviso = "Este identificador ya fue liquidado. Revisa el resultado original en tu historial.";
                        } else if (e.definitiva) aviso = e.message;
                        else throw e;
                        localStorage.removeItem(clave);
                        continue;
                    }
                }
                comprobarCuenta();
                // El recibo describe el resultado, no el saldo disponible ahora.
                notificarCambioMesa(respuesta.revisionMesa);
                const {creditos, creditosAlLiquidar, revisionMesa, ...resultado} = respuesta;
                respuesta = resultado;
                localStorage.setItem(clave, JSON.stringify({solicitud:ap, recibo:respuesta}));
                await presentar(respuesta, ap, animar);
                comprobarCuenta();
                localStorage.removeItem(clave);
            }
            const estado = await consultarEstadoMesa(true);
            comprobarCuenta();
            lista(estado, aviso, pendientes.length > 0);
            intentos = 0;
        };
        try {
            if (navigator.locks) await navigator.locks.request(prefijo, trabajar);
            else await trabajar();
        } catch (e) {
            intentos++;
            const automatico = !e.manual && intentos <= 4 && mismaSesion() && navigator.onLine;
            elemento.textContent = e.message + " · Saldo y mesa pendientes de sincronización." + (automatico ? " Recuperando la mesa…" : " Pulsa Consultar operación.");
            boton.hidden = false;
            reenviar.hidden = !claves().some(clave => {
                try { return !JSON.parse(localStorage.getItem(clave)).recibo; } catch { return false; }
            });
            if (automatico)
                reloj = setTimeout(() => ejecutar(), 1000 * 2 ** (intentos - 1));

        } finally { ocupado = false; }
    }
    boton.onclick = () => { intentos = 0; ejecutar(); };
    reenviar.onclick = () => { intentos = 0; ejecutar(undefined, true); };
    window.addEventListener("mesa-actualizada", e => {
        if (!ocupado && boton.hidden && !claves().length) sincronizarBloqueo(e.detail);
    });
    window.addEventListener("online", () => { if (!boton.hidden) ejecutar(); });
    return ejecutar;
}
