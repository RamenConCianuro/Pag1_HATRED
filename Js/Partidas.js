async function solicitarPartida(ruta, datos) {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Debes iniciar sesión para jugar con créditos.");

    const opciones = { headers: { "Authorization": "Bearer " + token } };
    if (datos !== undefined) {
        opciones.method = "POST";
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(datos);
    }
    const respuesta = await fetch(ruta, opciones);
    if (respuesta.status === 401 && localStorage.getItem("token") === token) {
        localStorage.removeItem("token");
        localStorage.removeItem("sesion");
        localStorage.removeItem("cuenta_activa");
        window.location.href = "Login.html";
    }

    const estado = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
        throw new Error(estado.mensaje || "No se pudo conectar con la API.");
    }
    return estado;
}

function informarSaldo(creditos, finalizada = false) {
    window.dispatchEvent(new CustomEvent("saldo-actualizado", {
        detail: { creditos, finalizada }
    }));
}
