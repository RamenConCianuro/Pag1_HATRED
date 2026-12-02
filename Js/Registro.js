function registro() {
    return {
        usuario: "",
        clave: "",
        mensaje: "",
        exito: false,
        enviando: false,

        async registrar() {
            this.mensaje = "";
            this.exito = false;
            this.enviando = true;

            try {
                const respuesta = await fetch("/api/registro", {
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
                    throw new Error(datos.mensaje || "No se pudo crear la cuenta.");
                }

                this.exito = true;
                this.mensaje = datos.mensaje;
                this.usuario = "";
                this.clave = "";

                setTimeout(() => {
                    window.location.href = "Login.html";
                }, 1200);
            } catch (error) {
                this.exito = false;
                this.mensaje = error.message;
            } finally {
                this.enviando = false;
            }
        }
    };
}