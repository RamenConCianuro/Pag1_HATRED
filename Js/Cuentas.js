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
            exigirSesionMesa();
            const token = sesionMesa.token;

            if (!token) {
                this.limpiarSesionLocal();
                this.cargando = false;
                return;
            }

            const lectura = iniciarLecturaSaldo();
            try {
                const resPerfil = await fetch("/api/perfil", {
                    cache: "no-store", headers: { "Authorization": "Bearer " + token }
                });

                if (!mismaSesion() || saliendoDeCuenta) return;
                if (resPerfil.status === 401) {
                    this.limpiarSesionLocal();
                    if (document.getElementById("manual")) window.location.replace("Login.html");
                    this.cargando = false;
                    return;
                }

                if (!resPerfil.ok) throw new Error("Error al cargar el perfil");

                const perfil = await resPerfil.json();
                if (!mismaSesion() || saliendoDeCuenta) return;
                if (perfil.id !== sesionMesa.cuenta) return;
                aplicarLecturaSaldo(lectura, perfil);
                if (saldoConfirmado === null) await consultarEstadoMesa();
                if (!mismaSesion() || saliendoDeCuenta) return;
                this.creditos = saldoConfirmado;
                this.cuenta = {...perfil, creditos:this.creditos};
                localStorage.setItem("cuenta_activa", JSON.stringify(this.cuenta));

                await this.cargarEstadisticas(token);
            } catch (error) {
                this.mensaje = "Error al conectar con el servidor";
            } finally {
                this.cargando = false;
            }
        },

        async cargarEstadisticas(token) {
            const respuesta = await fetch("/api/estadisticas", {
                headers: { "Authorization": "Bearer " + token }
            });
            if (respuesta.ok) {
                const estadisticas = await respuesta.json();
                if (mismaSesion()) this.estadisticas = estadisticas;
            }
        },

        actualizarCreditos(evento) {
            this.creditos = evento.detail.creditos;
            if (this.cuenta) {
                this.cuenta.creditos = this.creditos;
                localStorage.setItem("cuenta_activa", JSON.stringify(this.cuenta));
            }
            if (this.cuenta && evento.detail.finalizada) {
                this.cargarEstadisticas(localStorage.getItem("token")).catch(() => {
                    this.mensaje = "No se pudieron actualizar las estadísticas.";
                });
            }
        },

        async modificarSaldo() {
            exigirSesionMesa();
            const token = sesionMesa.token;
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
                exigirSesionMesa();
                if (res.status === 401) this.limpiarSesionLocal();
                if (!res.ok) throw new Error(datos.mensaje || "Error al actualizar");

                informarSaldo(datos);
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

        async cerrarSesion() {
            exigirSesionMesa();
            const token = sesionMesa.token;
            saliendoDeCuenta = true;
            this.limpiarSesionLocal();
            try {
                if (token) {
                    const r = await fetch("/api/logout",{method:"POST",headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(4000)});
                    if (!r.ok && r.status !== 401) throw new Error();
                }
            } catch {
                alert("La sesión se cerró en este navegador. El servidor no confirmó la revocación.");
            }
            location.replace("index.html");
        }
    };
}
