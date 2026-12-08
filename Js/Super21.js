// Motor de práctica. Usa el mismo formato de mano que la API.
function mesaPractica21(apuesta) {
    const mazo = [];
    for (const palo of ["C","D","H","S"]) {
        for (const valor of ["A",2,3,4,5,6,7,8,9,10,"J","Q","K"]) mazo.push(valor + "-" + palo);
    }
    for (let i = mazo.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mazo[i], mazo[j]] = [mazo[j], mazo[i]];
    }
    const dealer = [mazo.pop(), mazo.pop()];
    const jugador = [mazo.pop(), mazo.pop()];
    let resultado = null;
    function puntos(mano) {
        let suma = 0, ases = 0;
        for (const carta of mano) {
            const valor = carta.split("-")[0];
            suma += valor === "A" ? 11 : Number(valor) || 10;
            if (valor === "A") ases++;
        }
        while (suma > 21 && ases > 0) { suma -= 10; ases--; }
        return suma;
    }
    function estado() {
        return {partida:{apuesta, resultado, jugador:[...jugador], dealer:resultado ? [...dealer] : ["BACK",dealer[1]],
            puntosJugador:puntos(jugador), puntosDealer:resultado ? puntos(dealer) : null}};
    }
    function jugar(accion) {
        if (accion === "pedir") {
            jugador.push(mazo.pop());
            if (puntos(jugador) > 21) resultado = "perder";
        } else {
            while (puntos(dealer) < 17) dealer.push(mazo.pop());
            const casa = puntos(dealer), mano = puntos(jugador);
            resultado = casa > 21 || mano > casa ? "ganar" : mano === casa ? "empatar" : "perder";
        }
        return estado();
    }
    return {estado, jugar};
}
