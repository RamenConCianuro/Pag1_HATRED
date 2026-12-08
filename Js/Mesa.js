const modoUsuario = Boolean(localStorage.getItem("token"));
document.documentElement.classList.toggle("modo-usuario", modoUsuario);

const Mesa = (() => {
    let contexto;
    let activo = localStorage.getItem("sonido-mesas") !== "off";
    const suave = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    function preparar() {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio || !activo) return;
        contexto ??= new Audio();
        if (contexto.state === "suspended") contexto.resume().catch(() => {});
    }

    // Pulsos cortos de madera, papel y metal.
    const efectos = {
        carta: [1900, .12, .11], vuelta: [2700, .18, .13], dado: [930, .055, .23],
        bola: [1900, .034, .15], cilindro: [980, .038, .16], carga: [620, .11, .24],
        parada: [430, .09, .21], paso: [800, .05, .19]
    };
    function tocar(tipo) {
        if (!activo || contexto?.state !== "running") return;
        const [hz, duracion, volumen] = efectos[tipo];
        const buffer = contexto.createBuffer(1, Math.ceil(contexto.sampleRate * duracion), contexto.sampleRate);
        const muestra = buffer.getChannelData(0);
        for (let i = 0; i < muestra.length; i++) muestra[i] = Math.random() * 2 - 1;
        const fuente = contexto.createBufferSource();
        const filtro = contexto.createBiquadFilter();
        const nivel = contexto.createGain();
        fuente.buffer = buffer;
        filtro.type = "bandpass";
        filtro.frequency.value = hz;
        nivel.gain.setValueAtTime(volumen, contexto.currentTime);
        nivel.gain.exponentialRampToValueAtTime(.001, contexto.currentTime + duracion);
        fuente.connect(filtro).connect(nivel).connect(contexto.destination);
        fuente.start();
    }
    document.addEventListener("pointerdown", preparar, {capture:true});
    document.addEventListener("keydown", preparar, {capture:true});
    document.addEventListener("DOMContentLoaded", () => {
        const guia = document.getElementById("manual");
        const boton = document.getElementById("guia");
        boton.onclick = () => guia.showModal();
        guia.querySelectorAll(".cierre").forEach(b => b.onclick = () => guia.close());
        guia.addEventListener("click", e => {
            const r = guia.getBoundingClientRect();
            if (e.target === guia && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) guia.close();
        });
        const sonido = document.getElementById("sonido");
        function mostrar() {
            sonido.textContent = activo ? "Sonido activo" : "Sonido apagado";
            sonido.setAttribute("aria-pressed", activo);
        }
        mostrar();
        sonido.onclick = () => {
            activo = !activo;
            localStorage.setItem("sonido-mesas", activo ? "on" : "off");
            mostrar();
            preparar();
            tocar("paso");
        };
    });
    return { preparar, tocar, suave, get activo() { return activo; } };
})();
