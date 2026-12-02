function login() {
    return {
        usuario: "",
        clave: "",
        mensaje: "",
        cargando: false,

        cargarCuentas() {
            // Se mantiene por compatibilidad con x-init="cargarCuentas()" en Login.html
            this.cargando = false;
        },

        async iniciarSesion() {
            if (this.usuario.trim() === "" || this.clave === "") {
                this.mensaje = "Completa el usuario y la contraseña";
                return;
            }

            this.cargando = true;
            this.mensaje = "";

            try {
                const respuesta = await fetch("/api/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        usuario: this.usuario.trim(),
                        clave: this.clave
                    })
                });

                const datos = await respuesta.json().catch(() => ({
                    mensaje: "Respuesta inválida del servidor."
                }));

                if (!respuesta.ok) {
                    throw new Error(datos.mensaje || "Usuario o contraseña incorrectos");
                }

                // Guardamos el JWT y los datos de sesión en localStorage
                localStorage.setItem("token", datos.token);
                localStorage.setItem("sesion", datos.usuario.id);
                localStorage.setItem("cuenta_activa", JSON.stringify(datos.usuario));
                localStorage.setItem("creditos_" + datos.usuario.id, datos.usuario.creditos);

                window.location.href = "index.html";
            } catch (error) {
                this.mensaje = error.message;
            } finally {
                this.cargando = false;
            }
        }
    };
}