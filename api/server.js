require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json({ limit: '20kb' }));

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const JWT_SECRET = process.env.JWT_SECRET;
const LIMITE_CREDITOS = 10000;

if (!JWT_SECRET) {
  console.error('ERROR FATAL: Falta la variable de entorno JWT_SECRET');
  process.exit(1);
}

const cliente = new MongoClient(MONGODB_URI);
let usuarios;
let registros;

// Middleware de autenticación y autorización con JWT
function requireJWT(req, res, next) {
  const authHeader = req.get('authorization') || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ mensaje: 'Falta token de autenticación.' });
  }

  try {
    const claims = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'esquilax-bet-api',
      audience: 'esquilax-bet-web'
    });

    req.auth = { userId: claims.sub };
    next();
  } catch (error) {
    return res.status(401).json({ mensaje: 'Token inválido o vencido.' });
  }
}

// ================= RUTAS PÚBLICAS =================

// POST /api/registro
app.post('/api/registro', async (req, res) => {
  try {
    const usuario = String(req.body?.usuario || '').trim();
    const clave = req.body?.clave;

    if (usuario.length < 3 || typeof clave !== 'string' || clave.length < 6) {
      return res.status(400).json({
        mensaje: 'El usuario/correo debe tener al menos 3 caracteres y la contraseña al menos 6.'
      });
    }

    const usuarioNormalizado = usuario.toLowerCase();
    const existente = await usuarios.findOne({ usuarioNormalizado });
    if (existente) {
      return res.status(409).json({ mensaje: 'Esa cuenta ya está registrada.' });
    }

    const claveHash = await bcrypt.hash(clave, 12);
    const nuevoUsuario = {
      usuario,
      usuarioNormalizado,
      claveHash,
      creditos: 1000, // Saldo inicial de bienvenida
      tipo: 'jugador',
      activo: true,
      creadoEn: new Date()
    };

    await usuarios.insertOne(nuevoUsuario);
    res.status(201).json({ mensaje: 'Cuenta creada correctamente. Ya puedes iniciar sesión.' });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ mensaje: 'Esa cuenta ya está registrada.' });
    }
    console.error('Error en POST /api/registro:', error.message);
    res.status(500).json({ mensaje: 'Error interno al crear la cuenta.' });
  }
});

// POST /api/login
app.post('/api/login', async (req, res) => {
  try {
    const usuarioNormalizado = String(req.body?.usuario || '').trim().toLowerCase();
    const clave = req.body?.clave;

    if (!usuarioNormalizado || typeof clave !== 'string' || !clave) {
      return res.status(400).json({ mensaje: 'Completa usuario y contraseña.' });
    }

    const persona = await usuarios.findOne({ usuarioNormalizado, activo: true });
    const coincide = persona && (await bcrypt.compare(clave, persona.claveHash));

    if (!coincide) {
      return res.status(401).json({ mensaje: 'Usuario o contraseña incorrectos.' });
    }

    const token = jwt.sign(
      { sub: persona._id.toString() },
      JWT_SECRET,
      {
        algorithm: 'HS256',
        issuer: 'esquilax-bet-api',
        audience: 'esquilax-bet-web',
        expiresIn: '2h'
      }
    );

    res.json({
      mensaje: 'Inicio de sesión exitoso.',
      token,
      tokenType: 'Bearer',
      usuario: {
        id: persona._id.toString(),
        usuario: persona.usuario,
        creditos: persona.creditos,
        tipo: persona.tipo || 'jugador'
      }
    });
  } catch (error) {
    console.error('Error en POST /api/login:', error.message);
    res.status(500).json({ mensaje: 'Error interno al iniciar sesión.' });
  }
});

// ================= RUTAS PROTEGIDAS CON JWT =================

// GET /api/perfil (Obtiene datos y créditos del usuario autenticado)
app.get('/api/perfil', requireJWT, async (req, res) => {
  try {
    const persona = await usuarios.findOne(
      { _id: new ObjectId(req.auth.userId) },
      { projection: { claveHash: 0 } }
    );

    if (!persona) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado.' });
    }

    res.json({
      id: persona._id.toString(),
      usuario: persona.usuario,
      creditos: persona.creditos,
      tipo: persona.tipo || 'jugador'
    });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener el perfil.' });
  }
});

// PUT /api/perfil/creditos (Actualiza el saldo en MongoDB del usuario autenticado)
app.put('/api/perfil/creditos', requireJWT, async (req, res) => {
  try {
    const creditos = Number(req.body?.creditos);
    if (!Number.isFinite(creditos) || creditos < 0 || creditos > LIMITE_CREDITOS) {
      return res.status(400).json({ mensaje: `El saldo debe estar entre 0 y ${LIMITE_CREDITOS}.` });
    }

    const saldoRedondeado = Math.round(creditos * 100) / 100;
    await usuarios.updateOne(
      { _id: new ObjectId(req.auth.userId) },
      { $set: { creditos: saldoRedondeado } }
    );

    res.json({ mensaje: 'Saldo actualizado.', creditos: saldoRedondeado });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al actualizar créditos.' });
  }
});

// GET /api/registros (Historial de partidas exclusivo del usuario autenticado)
app.get('/api/registros', requireJWT, async (req, res) => {
  try {
    const lista = await registros
      .find({ userId: req.auth.userId })
      .sort({ fecha: -1 })
      .limit(20)
      .toArray();

    res.json(lista);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al consultar historial de partidas.' });
  }
});

// POST /api/registros (Guarda una partida en MongoDB y actualiza saldo del usuario)
app.post('/api/registros', requireJWT, async (req, res) => {
  try {
    const juego = String(req.body?.juego || '').trim();
    const resultado = String(req.body?.resultado || '').trim();
    const apuesta = Number(req.body?.apuesta || 0);
    const saldoFinal = Number(req.body?.saldoFinal);

    if (!juego || !resultado || !Number.isFinite(saldoFinal) || saldoFinal < 0 || saldoFinal > LIMITE_CREDITOS) {
      return res.status(400).json({ mensaje: 'Datos de partida inválidos.' });
    }

    const saldoRedondeado = Math.round(saldoFinal * 100) / 100;

    const nuevoRegistro = {
      userId: req.auth.userId,
      juego,
      resultado,
      apuesta,
      saldoFinal: saldoRedondeado,
      fecha: new Date()
    };

    await registros.insertOne(nuevoRegistro);
    await usuarios.updateOne(
      { _id: new ObjectId(req.auth.userId) },
      { $set: { creditos: saldoRedondeado } }
    );

    res.status(201).json({
      mensaje: 'Partida registrada.',
      creditos: saldoRedondeado,
      registro: nuevoRegistro
    });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al guardar la partida.' });
  }
});

async function iniciarServidor() {
  await cliente.connect();
  const db = cliente.db('esquilax_bet');
  usuarios = db.collection('usuarios');
  registros = db.collection('registros');

  await usuarios.createIndex({ usuarioNormalizado: 1 }, { unique: true });
  await registros.createIndex({ userId: 1, fecha: -1 });

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`API Esquilax Bet escuchando en http://127.0.0.1:${PORT}`);
  });
}

iniciarServidor().catch((error) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});