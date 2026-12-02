function cuentaInicio() {
    return {
        cuenta: null,
        creditos: 0,
        estadisticas: { partidas: 0, victorias: 0, derrotas: 0 },
        nuevoSaldo: "",
        mensaje: "",
        cargando: true,
        mostrarMenu: false,

        async cargarCuenta() {
            const token = localStorage.getItem("token");

            if (!token) {
                this.limpiarSesionLocal();
                this.cargando = false;
                return;
            }

            try {
                // Consultar perfil protegido con JWT
                const resPerfil = await fetch("/api/perfil", {
                    headers: { "Authorization": "Bearer " + token }
                });

                if (resPerfil.status === 401) {
                    this.limpiarSesionLocal();
                    this.cargando = false;
                    return;
                }

                if (!resPerfil.ok) throw new Error("Error al cargar el perfil");

                const perfil = await resPerfil.json();
                this.cuenta = perfil;
                this.creditos = perfil.creditos;
                localStorage.setItem("sesion", perfil.id);
                localStorage.setItem("cuenta_activa", JSON.stringify(perfil));
                localStorage.setItem("creditos_" + perfil.id, perfil.creditos);

                // Consultar historial de partidas protegido con JWT
                const resRegistros = await fetch("/api/registros", {
                    headers: { "Authorization": "Bearer " + token }
                });

                if (resRegistros.ok) {
                    const lista = await resRegistros.json();
                    this.estadisticas.partidas = lista.length;
                    this.estadisticas.victorias = lista.filter(r => r.resultado === "ganar" || r.resultado === "victoria").length;
                    this.estadisticas.derrotas = lista.filter(r => r.resultado === "perder" || r.resultado === "derrota").length;
                }
            } catch (error) {
                this.mensaje = "Error al conectar con el servidor";
            } finally {
                this.cargando = false;
            }
        },

        async modificarSaldo() {
            const token = localStorage.getItem("token");
            if (!this.cuenta || this.cuenta.tipo !== "admin" || !token) return;

            let saldo = Number(this.nuevoSaldo);
            if (this.nuevoSaldo === "" || !Number.isInteger(saldo) || saldo < 0 || saldo > 10000) {
                this.mensaje = "Ingresa un saldo entre 0 y 10000";
                return;
            }

            try {
                const res = await fetch("/api/perfil/creditos", {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": "Bearer " + token
                    },
                    body: JSON.stringify({ creditos: saldo })
                });

                const datos = await res.json();
                if (!res.ok) throw new Error(datos.mensaje || "Error al actualizar");

                this.creditos = datos.creditos;
                localStorage.setItem("creditos_" + this.cuenta.id, datos.creditos);
                window.dispatchEvent(new Event("saldo-actualizado"));
                this.mensaje = "Saldo actualizado en MongoDB";
                this.nuevoSaldo = "";
            } catch (error) {
                this.mensaje = error.message;
            }
        },

        limpiarSesionLocal() {
            localStorage.removeItem("token");
            localStorage.removeItem("sesion");
            localStorage.removeItem("cuenta_activa");
            this.cuenta = null;
        },

        cerrarSesion() {
            this.limpiarSesionLocal();
            window.location.href = "index.html";
        }
    };
}