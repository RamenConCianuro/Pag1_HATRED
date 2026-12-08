require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomInt } = require('node:crypto');

const jardin = require('../Js/JardinLunar/reglas');

const app = express();
app.set("trust proxy", "loopback");
const leerJSON = express.json({ limit: '20kb' });

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const JWT_SECRET = process.env.JWT_SECRET;
const LIMITE = 10000;

if (!JWT_SECRET || JWT_SECRET === "reemplazar_por_una_clave_secreta_larga_en_el_servidor") {
    console.error('Falta JWT_SECRET en el archivo .env');
    process.exit(1);
}

const cliente = new MongoClient(MONGODB_URI);
let usuarios;
let registros, revocados, intentosLogin;
const { createHash, randomUUID } = require('node:crypto');
const huella = texto => createHash('sha256').update(texto).digest('hex');

async function requireJWT(req, res, next) {
    const cabecera = req.get('authorization') || '';
    const [tipo, token] = cabecera.split(' ');

    if (tipo !== 'Bearer' || !token) {
        return res.status(401).json({ mensaje: 'Falta el token de sesión.' });
    }

    let datos;
    try {
        datos = jwt.verify(token, JWT_SECRET, {
            algorithms: ['HS256'],
            issuer: 'esquilax-bet-api',
            audience: 'esquilax-bet-web'
        });
    } catch (error) {
        return res.status(401).json({ mensaje: 'La sesión es inválida o venció.' });
    }

    if (typeof datos.sub !== 'string' || !ObjectId.isValid(datos.sub)) {
        return res.status(401).json({ mensaje: 'La sesión es inválida.' });
    }

    try {
        req.sesionHash = huella(token);
        req.sesionExpira = new Date(datos.exp * 1000);
        if (await revocados.findOne({ _id: req.sesionHash })) return res.status(401).json({ mensaje: 'Sesión cerrada.' });
        req.cuenta = await usuarios.findOne(
            { _id: new ObjectId(datos.sub), activo: true },
            { projection: { claveHash: 0 } }
        );

        if (!req.cuenta) {
            return res.status(401).json({ mensaje: 'La cuenta ya no está activa.' });
        }
        for (const partida of [req.cuenta.partida, req.cuenta.ultimaPartida]) {
            if (['Jardín Lunar','Fortuna Dorada'].includes(partida?.juego)) partida.juego = 'Gabinete de Ámbar';
        }
        next();
    } catch (error) {
        next(error);
    }
}

function perfil(cuenta) {
    return {
        id: cuenta._id.toString(),
        usuario: cuenta.usuario,
        creditos: cuenta.creditos,
        revisionMesa: cuenta.revisionMesa ?? 0,
        tipo: cuenta.tipo || 'jugador'
    };
}

function limitarSaldo(saldo) {
    return Math.min(LIMITE, Math.round(saldo * 100) / 100);
}

function crearMazo() {
    const cartas = [];
    for (const pinta of ['C', 'D', 'H', 'S']) {
        for (const valor of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) {
            cartas.push(valor + '-' + pinta);
        }
    }

    for (let i = cartas.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        const carta = cartas[i];
        cartas[i] = cartas[j];
        cartas[j] = carta;
    }
    return cartas;
}

function puntos(mano) {
    let total = 0;
    let ases = 0;
    for (const carta of mano) {
        const valor = carta.split('-')[0];
        if (valor === 'A') {
            total += 11;
            ases++;
        } else {
            total += Number(valor) || 10;
        }
    }
    while (total > 21 && ases > 0) {
        total -= 10;
        ases--;
    }
    return total;
}

function jugarBlackjack(partida, accion) {
    if (accion === 'pedir') {
        partida.jugador.push(partida.mazo.pop());
        if (puntos(partida.jugador) > 21) {
            partida.mostrarDealer = true;
            return 'perder';
        }
        return null;
    }

    partida.mostrarDealer = true;
    while (puntos(partida.dealer) < 17) {
        partida.dealer.push(partida.mazo.pop());
    }
    const jugador = puntos(partida.jugador);
    const dealer = puntos(partida.dealer);
    if (dealer > 21 || jugador > dealer) return 'ganar';
    if (jugador === dealer) return 'empatar';
    return 'perder';
}

function jugarRuleta(partida, accion) {
    if (accion === 'detener') {
        partida.fase = 'disparos';
        return null;
    }
    if (accion === 'desistir') {
        return partida.seguros > 0 ? 'ganar' : 'empatar';
    }

    if (partida.seguros === partida.posBala) return 'perder';
    partida.seguros++;
    return partida.seguros === 5 ? 'ganar' : null;
}

function estadoPartida(partida, resultado = null) {
    const estado = {
        id: partida.id,
        juego: partida.juego,
        turno: partida.turno,
        apuesta: partida.apuesta,
        resultado
    };

    if (partida.juego === 'Gabinete de Ámbar') {
        return { ...estado, ...jardin.vistaJardin(partida) };
    }
    if (partida.juego === 'Super 21') {
        estado.jugador = partida.jugador;
        estado.puntosJugador = puntos(partida.jugador);
        estado.dealer = partida.mostrarDealer ? partida.dealer : ['BACK', partida.dealer[1]];
        estado.puntosDealer = partida.mostrarDealer ? puntos(partida.dealer) : null;
    } else {
        estado.fase = resultado ? 'fin' : partida.fase;
        estado.seguros = partida.seguros;
        estado.saldoProvisional = resultado === 'perder' ? 0
            : limitarSaldo(partida.apuesta * (1 + 0.5 * partida.seguros));
    }
    return estado;
}

async function guardarRegistro(cuenta) {
    if (!cuenta.registroPendiente) return;

    const { _id, ...registro } = cuenta.registroPendiente;
    await registros.updateOne(
        { _id },
        { $setOnInsert: registro },
        { upsert: true }
    );
    await usuarios.updateOne(
        { _id: cuenta._id, 'registroPendiente._id': _id },
        { $unset: { registroPendiente: '' } }
    );
}

// Rutas públicas

app.post('/api/registro', leerJSON, async (req, res, next) => {
    try {
        const usuario = typeof req.body?.usuario === 'string' ? req.body.usuario.trim() : '';
        const clave = req.body?.clave;

        if (usuario.length < 3 || typeof clave !== 'string' || clave.length < 6 ||
            Buffer.byteLength(clave, 'utf8') > 72) {
            return res.status(400).json({ mensaje: 'Usa al menos 3 caracteres para el usuario y una clave de 6 caracteres o más, con un máximo de 72 bytes.' });
        }

        const usuarioNormalizado = usuario.toLowerCase();
        if (await usuarios.findOne({ usuarioNormalizado })) {
            return res.status(409).json({ mensaje: 'Esa cuenta ya está registrada.' });
        }

        const claveHash = await bcrypt.hash(clave, 12);
        await usuarios.insertOne({
            usuario,
            usuarioNormalizado,
            claveHash,
            creditos: 1000,
            revisionMesa: 0,
            tipo: 'jugador',
            activo: true,
            creadoEn: new Date()
        });
        res.status(201).json({ mensaje: 'Cuenta creada. Ya puedes iniciar sesión.' });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ mensaje: 'Esa cuenta ya está registrada.' });
        }
        next(error);
    }
});

app.post('/api/login', leerJSON, async (req, res, next) => {
    try {
        const usuario = typeof req.body?.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
        const clave = req.body?.clave;
        if (!usuario || typeof clave !== 'string' || !clave) {
            return res.status(400).json({ mensaje: 'Completa usuario y contraseña.' });
        }

        const ventana = 15 * 60 * 1000;
        const bloque = Math.floor(Date.now() / ventana);
        const origen = huella(req.ip || req.socket.remoteAddress);
        const llave = huella(usuario + ':' + origen) + ':' + bloque;
        async function contar(id) {
            return intentosLogin.findOneAndUpdate({ _id:id }, {
                $inc:{cantidad:1}, $setOnInsert:{expira:new Date((bloque+1)*ventana)}
            }, {upsert:true,returnDocument:'after',includeResultMetadata:false});
        }
        const globalOrigen = await contar("trafico:" + origen + ':' + bloque);
        const claveFallos = "fallos:" + origen + ":" + bloque;
        const fallos = await intentosLogin.findOne({_id:claveFallos});
        const intentos = globalOrigen.cantidad <= 1200 && (fallos?.cantidad || 0) < 120
            ? await contar(llave) : null;
        if (!intentos || intentos.cantidad > 5) {
            res.set('Retry-After',String(Math.max(1,Math.ceil((globalOrigen.expira-Date.now())/1000))));
            return res.status(429).json({mensaje:'Demasiados intentos. Reintenta en ' + res.get('Retry-After') + ' segundos.'});
        }
        const cuenta = await usuarios.findOne({ usuarioNormalizado: usuario, activo: true });
        if (!cuenta || !(await bcrypt.compare(clave, cuenta.claveHash))) {
            await contar(claveFallos);
            await new Promise(fin => setTimeout(fin, 100 * 2 ** (intentos.cantidad - 1)));
            return res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos.' });
        }

        const limpio = await intentosLogin.deleteOne({_id:llave, cantidad:intentos.cantidad});
        if (!limpio.deletedCount) await intentosLogin.updateOne({_id:llave, cantidad:{$gt:0}}, {$inc:{cantidad:-1}});
        const token = jwt.sign({ sub: cuenta._id.toString() }, JWT_SECRET, {
            algorithm: 'HS256', jwtid: randomUUID(),
            issuer: 'esquilax-bet-api',
            audience: 'esquilax-bet-web',
            expiresIn: '2h'
        });
        res.json({
            mensaje: 'Inicio de sesión exitoso.',
            token,
            tokenType: 'Bearer',
            usuario: perfil(cuenta)
        });
    } catch (error) {
        next(error);
    }
});

// Rutas protegidas

app.use('/api', requireJWT, leerJSON);

app.post('/api/logout', async (req,res,next) => {
    try {
        await revocados.updateOne({ _id:req.sesionHash }, { $set:{expira:req.sesionExpira} }, { upsert:true });
        res.json({mensaje:'Sesión cerrada.'});
    } catch (error) { next(error); }
});

app.get('/api/perfil', (req, res) => {
    res.json(perfil(req.cuenta));
});

app.put('/api/perfil/creditos', async (req, res, next) => {
    try {
        if (req.cuenta.tipo !== 'admin') {
            return res.status(403).json({ mensaje: 'Solo un administrador puede modificar su saldo.' });
        }

        const creditos = req.body?.creditos;
        if (!Number.isFinite(creditos) || creditos < 0 || creditos > LIMITE) {
            return res.status(400).json({ mensaje: 'El saldo debe estar entre 0 y ' + LIMITE + '.' });
        }

        const saldo = limitarSaldo(creditos);
        const cambio = await usuarios.findOneAndUpdate(
            { _id: req.cuenta._id, activo: true, tipo: 'admin', partida: null },
            { $set: { creditos: saldo }, $inc: { revisionMesa: 1 } },
            { returnDocument: "after", projection: { creditos: 1, revisionMesa: 1 } }
        );

        if (!cambio) {
            return res.status(409).json({ mensaje: 'Termina tu partida antes de cambiar el saldo.' });
        }
        res.json({ mensaje: 'Saldo actualizado.', creditos: cambio.creditos, revisionMesa: cambio.revisionMesa });
    } catch (error) {
        next(error);
    }
});

app.get('/api/partidas/actual', (req, res) => {
    const partida = req.cuenta.partida;
    res.json({
        creditos: req.cuenta.creditos,
        revisionMesa: req.cuenta.revisionMesa ?? 0,
        partida: partida ? estadoPartida(partida) : null,
        ultimaPartida: req.cuenta.ultimaPartida || null
    });
});

app.post('/api/partidas', async (req, res, next) => {
    try {
        const cuenta = req.cuenta;
        const juego = ['Jardín Lunar','Fortuna Dorada'].includes(req.body?.juego) ? 'Gabinete de Ámbar' : req.body?.juego;
        if (juego !== 'Super 21' && juego !== 'Ruleta Rusa' && juego !== 'Gabinete de Ámbar') {
            return res.status(400).json({ mensaje: 'Elige un juego válido.' });
        }
        if (cuenta.partida) {
            if (cuenta.partida.juego !== juego) {
                return res.status(409).json({ mensaje: 'Tienes una partida pendiente de ' + cuenta.partida.juego + '.' });
            }
            return res.json({ creditos: cuenta.creditos, revisionMesa: cuenta.revisionMesa ?? 0, partida: estadoPartida(cuenta.partida) });
        }

        await guardarRegistro(cuenta);
        const partida = { id: new ObjectId().toString(), juego, turno: 0 };
        if (juego === 'Gabinete de Ámbar') {
            const lineas = req.body?.lineas;
            if (!Number.isInteger(lineas) || lineas < 1 || lineas > 9) {
                return res.status(400).json({ mensaje: 'Elige entre 1 y 9 líneas.' });
            }
            Object.assign(partida, jardin.crearJardin(lineas));
        } else if (juego === 'Super 21') {
            partida.apuesta = req.body?.apuesta;
            if (!Number.isInteger(partida.apuesta) || partida.apuesta < 1 || partida.apuesta > LIMITE) {
                return res.status(400).json({ mensaje: 'Ingresa una apuesta válida.' });
            }
            partida.mazo = crearMazo();
            partida.dealer = [partida.mazo.pop(), partida.mazo.pop()];
            partida.jugador = [partida.mazo.pop(), partida.mazo.pop()];
            partida.mostrarDealer = false;
        } else {
            partida.apuesta = cuenta.creditos;
            partida.posBala = randomInt(6);
            partida.seguros = 0;
            partida.fase = 'girando';
        }

        if (partida.apuesta <= 0 || partida.apuesta > cuenta.creditos) {
            return res.status(409).json({ mensaje: 'No tienes créditos suficientes para apostar.' });
        }

        const saldo = limitarSaldo(cuenta.creditos - partida.apuesta);
        const cambio = await usuarios.updateOne(
            { _id: cuenta._id, activo: true, partida: null, registroPendiente: null, creditos: cuenta.creditos, revisionMesa: cuenta.revisionMesa ?? null },
            { $set: { partida, creditos: saldo }, $inc: { revisionMesa: 1 } }
        );
        if (!cambio.matchedCount) {
            return res.status(409).json({ mensaje: 'El saldo o la partida cambió. Vuelve a intentarlo.' });
        }
        res.status(201).json({ creditos: saldo, revisionMesa: (cuenta.revisionMesa ?? 0) + 1, partida: estadoPartida(partida) });
    } catch (error) {
        next(error);
    }
});

app.post('/api/partidas/accion', async (req, res, next) => {
    try {
        const cuenta = req.cuenta;
        const partida = cuenta.partida;
        const { id, turno, accion } = req.body || {};
        if (typeof id !== 'string' || !ObjectId.isValid(id) || !Number.isInteger(turno) || turno < 0) {
            return res.status(400).json({ mensaje: 'La solicitud de partida es inválida.' });
        }

        if (cuenta.ultimaPartida?.id === id) {
            return res.json({ creditos: cuenta.creditos, revisionMesa: cuenta.revisionMesa ?? 0, partida: cuenta.ultimaPartida });
        }
        if (!partida || partida.id !== id) {
            return res.status(409).json({ mensaje: 'No tienes esa partida activa.' });
        }
        if (turno < partida.turno) {
            return res.json({ creditos: cuenta.creditos, revisionMesa: cuenta.revisionMesa ?? 0, partida: estadoPartida(partida) });
        }
        if (turno !== partida.turno) {
            return res.status(409).json({ mensaje: 'El turno cambió. Vuelve a cargar la partida.' });
        }

        let resultado;
        if (partida.juego === 'Gabinete de Ámbar') {
            try {
                resultado = jardin.avanzarJardin(partida, accion, req.body.indice, randomInt);
            } catch (error) {
                return res.status(400).json({ mensaje: error.message });
            }
        } else if (partida.juego === 'Super 21') {
            if (accion !== 'pedir' && accion !== 'plantar') {
                return res.status(400).json({ mensaje: 'Solo puedes pedir o plantar.' });
            }
            resultado = jugarBlackjack(partida, accion);
        } else {
            const acciones = partida.fase === 'girando' ? ['detener'] : ['disparar', 'desistir'];
            if (!acciones.includes(accion)) {
                return res.status(400).json({ mensaje: 'Esa acción no está disponible.' });
            }
            resultado = jugarRuleta(partida, accion);
        }

        partida.turno++;
        const estado = estadoPartida(partida, resultado);
        const cambios = { partida };
        let saldo = cuenta.creditos;
        if (resultado) {
            let pago = 0;
            if (partida.juego === 'Gabinete de Ámbar') {
                pago = partida.pendiente;
            } else if (partida.juego === 'Ruleta Rusa') {
                pago = estado.saldoProvisional;
            } else if (resultado === 'ganar') {
                pago = partida.apuesta * 1.5;
            } else if (resultado === 'empatar') {
                pago = partida.apuesta;
            }

            saldo = limitarSaldo(saldo + pago);
            cambios.partida = null;
            cambios.ultimaPartida = estado;
            cambios.creditos = saldo;
            if (partida.juego !== 'Ruleta Rusa' || resultado !== 'empatar') {
                cambios.registroPendiente = {
                    _id: new ObjectId(partida.id),
                    userId: cuenta._id.toString(),
                    juego: partida.juego,
                    resultado,
                    apuesta: partida.apuesta,
                    saldoFinal: saldo,
                    fecha: new Date()
                };
            }
        }

        const cambio = await usuarios.updateOne(
            { _id: cuenta._id, activo: true, 'partida.id': id, 'partida.turno': turno, revisionMesa: cuenta.revisionMesa ?? null },
            { $set: cambios, $inc: { revisionMesa: 1 } }
        );
        if (!cambio.matchedCount) {
            return res.status(409).json({ mensaje: 'El turno ya cambió. Inténtalo otra vez para actualizarlo.' });
        }

        if (cambios.registroPendiente) {
            guardarRegistro({ _id: cuenta._id, registroPendiente: cambios.registroPendiente })
                .catch(error => console.error('No se pudo archivar la partida:', error.message));
        }
        res.json({ creditos: saldo, revisionMesa: (cuenta.revisionMesa ?? 0) + 1, partida: estado });
    } catch (error) {
        next(error);
    }
});

// Ruleta Americana: 38 casillas (0..36 y 37 = "00"). La mesa define cada apuesta válida y su pago.
const MESA_RULETA = (() => {
    const rojos = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const mesa = new Map();
    const agregar = (clave, numeros, pago) => mesa.set(clave, { numeros: new Set(numeros), pago });
    const combinacion = (numeros, pago) => agregar('x:' + [...numeros].sort((a, b) => a - b).join('-'), numeros, pago);

    for (let n = 0; n <= 37; n++) agregar('n:' + n, [n], 35);
    for (let n = 1; n <= 36; n++) {
        const columna = Math.floor((n - 1) / 3);
        const fila = 2 - ((n - 1) % 3);
        if (columna < 11) combinacion([n, n + 3], 17);
        if (fila < 2) combinacion([n, n - 1], 17);
        if (columna < 11 && fila < 2) combinacion([n, n + 3, n - 1, n + 2], 8);
        if (fila === 2) combinacion([n, n + 1, n + 2], 11);
        if (fila === 2 && columna < 11) combinacion(rango(n, n + 5), 5);
    }
    [[0, 37], [0, 1], [37, 3], [0, 2], [37, 2]].forEach(par => combinacion(par, 17));
    for (let k = 1; k <= 3; k++) {
        agregar('col' + k, rango(1, 36).filter(n => n % 3 === k % 3), 2);
        agregar('d' + k, rango(12 * k - 11, 12 * k), 2);
    }
    agregar('low', rango(1, 18), 1);
    agregar('high', rango(19, 36), 1);
    agregar('even', rango(1, 36).filter(n => n % 2 === 0), 1);
    agregar('odd', rango(1, 36).filter(n => n % 2 === 1), 1);
    agregar('red', [...rojos], 1);
    agregar('black', rango(1, 36).filter(n => !rojos.has(n)), 1);
    return mesa;
})();

function normalizarClave(clave) {
    if (typeof clave !== 'string' || clave.length > 40) return null;
    if (!clave.startsWith('x:')) return clave;
    const numeros = clave.slice(2).split('-').map(Number);
    return numeros.every(Number.isInteger) ? 'x:' + numeros.sort((a, b) => a - b).join('-') : null;
}

app.get('/api/operaciones/:id', async (req,res,next) => {
    try {
        const id = req.params.id;
        if (!/^[a-f0-9]{32}$/.test(id)) return res.status(400).json({mensaje:'Identificador inválido.'});
        const pendiente = req.cuenta.registroPendiente;
        const registro = pendiente?.operacion === id ? pendiente :
            await registros.findOne({userId:req.cuenta._id.toString(),operacion:id});
        if (!registro) return res.set('Cache-Control','no-store').json({liquidada:false});
        const { creditos, revisionMesa, ...resultado } = registro.respuesta;
        res.set('Cache-Control','no-store').json({liquidada:true,juego:registro.juego,
            respuesta:{...resultado,creditosAlLiquidar:creditos}});
    } catch (error) { next(error); }
});

async function verificarOperacion(req,res,next) {
    try {
        const clave = req.body?.operacion;
        if (typeof clave !== 'string' || !/^[a-f0-9]{32}$/.test(clave)) return res.status(400).json({sinCargo:true,mensaje:'Identificador de apuesta inválido.'});
        const firma = huella(req.path + JSON.stringify(req.body));
        const cuenta = req.cuenta;
        const pendiente = cuenta.registroPendiente;
        const previa = pendiente?.operacion === clave ? pendiente :
            await registros.findOne({userId:cuenta._id.toString(), operacion:clave});
        if (previa) {
            if (previa.firma !== firma) return res.status(409).json({codigo:'operacion_distinta',mensaje:'El identificador ya corresponde a otra apuesta.'});
            return res.json({...previa.respuesta, creditos:cuenta.creditos, revisionMesa:cuenta.revisionMesa ?? 0});
        }
        cuenta.operacion = clave;
        cuenta.firma = firma;
        next();
    } catch (error) { next(error); }
}

app.post('/api/ruleta-americana/giro', verificarOperacion, async (req, res, next) => {
    try {
        const cuenta = req.cuenta;
        if (cuenta.partida) {
            return res.status(409).json({ sinCargo:true, mensaje: 'Tienes una partida pendiente de ' + cuenta.partida.juego + '.' });
        }

        const lista = req.body?.apuestas;
        if (!Array.isArray(lista) || lista.length === 0 || lista.length > 200) {
            return res.status(400).json({ sinCargo:true, mensaje: 'Coloca al menos una ficha en el tablero.' });
        }
        const porClave = new Map();
        let apuesta = 0;
        for (const item of lista) {
            const clave = normalizarClave(item?.clave);
            if (!MESA_RULETA.has(clave) || !Number.isInteger(item.monto) || item.monto < 1 || item.monto > LIMITE) {
                return res.status(400).json({ sinCargo:true, mensaje: 'La apuesta enviada es inválida.' });
            }
            porClave.set(clave, (porClave.get(clave) || 0) + item.monto);
            apuesta += item.monto;
        }
        if (apuesta > cuenta.creditos) {
            return res.status(409).json({ sinCargo:true, mensaje: 'No tienes créditos suficientes para apostar.' });
        }

        await guardarRegistro(cuenta);
        const numero = randomInt(38);
        let pago = 0;
        for (const [clave, monto] of porClave) {
            const zona = MESA_RULETA.get(clave);
            if (zona.numeros.has(numero)) pago += monto * (zona.pago + 1);
        }

        await liquidarMesa(cuenta, res, 'Ruleta Americana', apuesta, pago, { numero });
    } catch (error) {
        next(error);
    }
});

async function liquidarMesa(cuenta, res, juego, apuesta, pago, detalle) {
    const saldo = limitarSaldo(cuenta.creditos - apuesta + pago);
    const resultado = pago > apuesta ? 'ganar' : pago === apuesta ? 'empatar' : 'perder';
    const respuesta = { creditos: saldo, revisionMesa: (cuenta.revisionMesa ?? 0) + 1, apuesta, pago, pagoAcreditado: limitarSaldo(saldo - cuenta.creditos + apuesta), resultado, ...detalle };
    const registroPendiente = {
        operacion:cuenta.operacion, firma:cuenta.firma, respuesta,
        _id: new ObjectId(),
        userId: cuenta._id.toString(),
        juego,
        resultado,
        apuesta,
        saldoFinal: saldo,
        fecha: new Date()
    };
    const cambio = await usuarios.updateOne(
        { _id: cuenta._id, activo: true, revisionMesa: cuenta.revisionMesa ?? null, partida: null, registroPendiente: null, creditos: cuenta.creditos },
        { $inc:{revisionMesa:1}, $set: { creditos: saldo, registroPendiente } }
    );
    if (!cambio.matchedCount) {
        return res.status(409).json({ mensaje: 'El saldo o la partida cambió. Vuelve a intentarlo.' });
    }

    guardarRegistro({ _id: cuenta._id, registroPendiente })
        .catch(error => console.error('No se pudo archivar la partida:', error.message));
    res.json(respuesta);
}

app.post('/api/dados/lanzar', verificarOperacion, async (req, res, next) => {
    try {
        const cuenta = req.cuenta;
        const { modo, prediccion, apuesta } = req.body || {};
        let favorables;
        if (modo === 'parity' && ['par', 'impar'].includes(prediccion)) favorables = 18;
        if (modo === 'sum' && Number.isInteger(prediccion) && prediccion >= 2 && prediccion <= 12)
            favorables = 6 - Math.abs(7 - prediccion);
        if (modo === 'double' && Number.isInteger(prediccion) && prediccion >= 1 && prediccion <= 6) favorables = 1;
        if (!favorables || !Number.isInteger(apuesta) || apuesta < 100 || apuesta > 5000)
            return res.status(400).json({ sinCargo:true, mensaje: 'Comprueba la predicción y el importe de la apuesta.' });
        if (cuenta.partida) return res.status(409).json({ sinCargo:true, mensaje: 'Termina tu partida de ' + cuenta.partida.juego + '.' });
        if (apuesta > cuenta.creditos) return res.status(409).json({ sinCargo:true, mensaje: 'Saldo insuficiente.' });
        await guardarRegistro(cuenta);
        const dados = [randomInt(1, 7), randomInt(1, 7)];
        const suma = dados[0] + dados[1];
        const acierto = modo === 'parity' ? (suma % 2 === 0) === (prediccion === 'par')
            : modo === 'sum' ? suma === prediccion : dados.every(dado => dado === prediccion);
        const pago = acierto ? Math.floor(apuesta * 342 / (10 * favorables)) : 0;
        await liquidarMesa(cuenta, res, 'Dados', apuesta, pago, { dados });
    } catch (error) {
        next(error);
    }
});

app.get('/api/registros', async (req, res, next) => {
    try {
        await guardarRegistro(req.cuenta);
        const lista = await registros.find({ userId: req.cuenta._id.toString() })
            .sort({ fecha: -1 }).limit(20).toArray();
        res.json(lista);
    } catch (error) {
        next(error);
    }
});

app.post('/api/registros', async (req, res, next) => {
    try {
        const id = req.body?.id;
        if (typeof id !== 'string' || !ObjectId.isValid(id)) {
            return res.status(400).json({ mensaje: 'Indica el identificador de la partida terminada.' });
        }
        await guardarRegistro(req.cuenta);
        const registro = await registros.findOne({ _id: new ObjectId(id), userId: req.cuenta._id.toString() });
        if (!registro) {
            return res.status(404).json({ mensaje: 'Partida registrada no encontrada.' });
        }
        res.json({ mensaje: 'Partida registrada.', creditos: req.cuenta.creditos, revisionMesa: req.cuenta.revisionMesa ?? 0, registro });
    } catch (error) {
        next(error);
    }
});

app.get('/api/estadisticas', async (req, res, next) => {
    try {
        await guardarRegistro(req.cuenta);
        const grupos = await registros.aggregate([
            { $match: { userId: req.cuenta._id.toString() } },
            { $group: { _id: '$resultado', total: { $sum: 1 } } }
        ]).toArray();

        const estadisticas = { partidas: 0, victorias: 0, derrotas: 0 };
        for (const grupo of grupos) {
            estadisticas.partidas += grupo.total;
            if (grupo._id === 'ganar' || grupo._id === 'victoria') estadisticas.victorias += grupo.total;
            if (grupo._id === 'perder' || grupo._id === 'derrota') estadisticas.derrotas += grupo.total;
        }
        res.json(estadisticas);
    } catch (error) {
        next(error);
    }
});

app.use('/api', (req, res) => {
    res.status(404).json({ mensaje: 'Ruta no encontrada.' });
});

app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ sinCargo:true, mensaje: 'Los datos enviados no son JSON válido.' });
    }
    if (error.type === 'entity.too.large') {
        return res.status(413).json({ sinCargo:true, mensaje: 'Los datos enviados son demasiado grandes.' });
    }
    console.error(error.message);
    res.status(500).json({ mensaje: 'No se pudo completar la solicitud.' });
});

async function iniciarServidor() {
    await cliente.connect();
    const db = cliente.db('esquilax_bet');
    usuarios = db.collection('usuarios');
    registros = db.collection('registros');

    revocados = db.collection('sesionesRevocadas');
    intentosLogin = db.collection('intentosLogin');
    await revocados.createIndex({expira:1},{expireAfterSeconds:0});
    await intentosLogin.createIndex({expira:1},{expireAfterSeconds:0});
    await registros.createIndex({userId:1,operacion:1},{unique:true,partialFilterExpression:{operacion:{$type:'string'}}});
    await usuarios.createIndex({ usuarioNormalizado: 1 }, { unique: true });
    await registros.createIndex({ userId: 1, fecha: -1 });

    app.listen(PORT, '127.0.0.1', () => {
        console.log('API Esquilax Bet escuchando en http://127.0.0.1:' + PORT);
    });
}

iniciarServidor().catch(error => {
    console.error('No se pudo iniciar la API:', error.message);
    process.exit(1);
});
