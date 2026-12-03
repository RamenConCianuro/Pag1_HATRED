function cuentaInicio() {
    return {
        cuenta: null,
        creditos: 0,
        nuevoSaldo: "",
        mensaje: "",
        cargando: true,
        mostrarMenu: false,

        async cargarCuenta() {
            let id = localStorage.getItem("sesion");

            if (id !== null) {
                try {
                    let guardada = localStorage.getItem("cuenta_activa");
                    if (guardada) {
                        let datos = JSON.parse(guardada);
                        if (String(datos.id) === id) this.cuenta = datos;
                    }
                    if (!this.cuenta) {
                        let respuesta = await fetch("Json/Cuentas.json");
                        if (!respuesta.ok) respuesta = await fetch("Cuentas.json");
                        if (!respuesta.ok) throw new Error("No se pudo cargar");
                        const cuentas = await respuesta.json();
                        this.cuenta = cuentas.find(c => String(c.id) === id) || null;
                        if (this.cuenta) localStorage.setItem("cuenta_activa", JSON.stringify(this.cuenta));
                    }

                    if (this.cuenta) {
                        let saldoGuardado = localStorage.getItem("creditos_" + id);
                        if (saldoGuardado === null) {
                            this.creditos = this.cuenta.creditos;
                        } else {
                            this.creditos = Number(saldoGuardado);
                        }
                    }
                } catch (error) {
                    this.mensaje = "Error al cargar la cuenta";
                }
            }
            this.cargando = false;
        },

<<<<<<< Updated upstream
        actualizarCreditos() {
            if (this.cuenta) {
                let guardado = localStorage.getItem("creditos_" + this.cuenta.id);
                if (guardado !== null) this.creditos = Number(guardado);
            }
        },

        modificarSaldo() {
            if (!this.cuenta || this.cuenta.tipo !== "admin") return;
=======
            try {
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
                this.estadisticas = await respuesta.json();
            }
        },

        actualizarCreditos(evento) {
            if (!this.cuenta) return;

            this.creditos = evento.detail.creditos;
            if (evento.detail.finalizada) {
                this.cargarEstadisticas(localStorage.getItem("token")).catch(() => {
                    this.mensaje = "No se pudieron actualizar las estadísticas.";
                });
            }
        },

        async modificarSaldo() {
            const token = localStorage.getItem("token");
            if (!this.cuenta || this.cuenta.tipo !== "admin" || !token) return;
>>>>>>> Stashed changes

            let saldo = Number(this.nuevoSaldo);
            if (this.nuevoSaldo === "" || !Number.isInteger(saldo) || saldo < 0 || saldo > 10000) {
                this.mensaje = "Ingresa un saldo entre 0 y 10000";
                return;
            }

<<<<<<< Updated upstream
            this.creditos = saldo;
            localStorage.setItem("creditos_" + this.cuenta.id, saldo);
            window.dispatchEvent(new Event("saldo-actualizado"));
            this.mensaje = "Saldo actualizado";
            this.nuevoSaldo = "";
=======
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
                if (res.status === 401) this.limpiarSesionLocal();
                if (!res.ok) throw new Error(datos.mensaje || "Error al actualizar");

                this.creditos = datos.creditos;
                informarSaldo(datos.creditos);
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
>>>>>>> Stashed changes
        },

        cerrarSesion() {
            localStorage.removeItem("sesion");
            localStorage.removeItem("cuenta_activa");
            window.location.href = "index.html";
        }
    };
}
