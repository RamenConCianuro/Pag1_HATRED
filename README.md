# Esquilax Bet

Proyecto universitario de casino con créditos virtuales. Incluye Super 21, Ruleta Rusa, Dados, Ruleta Americana y Gabinete de Ámbar. Los juegos ofrecen práctica sin sesión y partidas con saldo persistente al iniciar sesión.

- URL pública: <http://35.171.31.215/>
- Elastic IP: `35.171.31.215`
- Repositorio: <https://github.com/RamenConCianuro/Pag1_HATRED>
- Integrantes: completar con los nombres del grupo en Canvas.

## Cuenta de evaluación

La cuenta de administrador puede modificar su propio saldo entre 0 y 10.000 créditos cuando no tiene una partida activa. **Credenciales de evaluación para Canvas (entrega privada).** Usuario `Admin`, contraseña `Admin123`. Retira esta línea antes de publicar el README en GitHub.

## Arquitectura

- **Frontend.** HTML, CSS y Alpine.js. Los formularios y las mesas llaman a la API con `fetch()`. `Vendor/` contiene las dependencias del navegador.
- **API.** Express ejecuta `api/server.js`. Valida las solicitudes, calcula los resultados y controla el acceso a cada cuenta. Al instalar el proyecto, conserva `api/` y `Js/` como carpetas hermanas porque Express importa las reglas de Gabinete de Ámbar.
- **MongoDB.** La base `esquilax_bet` guarda las cuentas, el saldo y las partidas activas en `usuarios`, y el historial en `registros`. `sesionesRevocadas` e `intentosLogin` guardan información temporal de sesión y acceso.
- **AWS.** Nginx sirve el frontend desde `/var/www/esquilax` y reenvía `/api/` a Express en `127.0.0.1:3000`. PM2 administra `esquilax-api`. Su arranque automático se configura con systemd y se verifica con `systemctl is-enabled pm2-ubuntu`, que debe devolver `enabled`.

## Ejecutar la API

Con Node.js y MongoDB instalados y MongoDB activo, ejecuta desde la raíz del proyecto:

```bash
cd api
npm ci
cp -n .env.example .env
npm start
```

Antes de `npm start`, configura `JWT_SECRET` en `api/.env`. El ejemplo usa MongoDB local y el puerto 3000. Conserva el archivo fuera de Git y de la raíz pública. Para usar también el frontend, sirve los archivos públicos con Nginx y conserva el prefijo `/api/` al reenviar las solicitudes a Express.

En AWS, desde `api/`, usa `pm2 start server.js --name esquilax-api` para crear el proceso o `pm2 restart esquilax-api` si ya existe. Guarda la lista con `pm2 save`.

## Registro, sesión y rutas

El registro guarda un hash bcrypt. El login devuelve un JWT firmado con vigencia de dos horas. El navegador lo envía en `Authorization: Bearer <token>`. Express verifica el token y la cuenta activa. Las operaciones privadas usan la identidad del token para consultar o modificar los datos de esa cuenta.

| Acceso | Método y ruta |
|---|---|
| Público | `POST /api/registro`, `POST /api/login` |
| Cuenta autenticada | `GET /api/perfil`, `POST /api/logout` |
| Administrador | `PUT /api/perfil/creditos` |
| Cuenta autenticada | `GET /api/partidas/actual`, `POST /api/partidas`, `POST /api/partidas/accion` |
| Cuenta autenticada | `POST /api/dados/lanzar`, `POST /api/ruleta-americana/giro`, `GET /api/operaciones/:id` |
| Cuenta autenticada | `GET /api/registros`, `POST /api/registros`, `GET /api/estadisticas` |

## Pruebas de aceptación

| Nº | Cómo repetir la prueba | Resultado observado |
|---|---|---|
| 1 | Registra un usuario, inicia sesión y repite con datos inválidos, usuario duplicado y contraseña incorrecta. | **Local.** Los datos válidos funcionaron y los inválidos fueron rechazados. |
| 2 | Solicita cada ruta interna sin enviar el encabezado de autorización. | **Local.** Las 12 rutas devolvieron `401`. |
| 3 | Repite las solicitudes con un token inválido y con un JWT firmado pero vencido. | **Local.** Las 12 rutas devolvieron `401` en ambos casos. |
| 4 | Inicia sesión con dos cuentas e intenta consultar desde una el registro o recibo de la otra. | **Local.** Cada cuenta tuvo acceso únicamente a sus datos. |
| 5 | Inicia una partida y reinicia Express. Vuelve a consultar el saldo y la partida. | **Local.** Se conservaron el saldo de 875 créditos y la partida activa de 125. |
| 6 | Abre la URL pública, inicia sesión, juega una ronda de Dados y revisa la petición en **Red** del navegador. | **AWS.** `POST /api/dados/lanzar` pasó por Nginx y devolvió `200 OK` de Express. Los dados sumaron 10, se descontaron 100 créditos y la interfaz mostró 900 créditos y una derrota. |

**Comprobación adicional en AWS.** Se volvió a probar el cambio de saldo con una cuenta administradora y la operación funcionó. Durante un arranque previo de la instancia, Nginx devolvió `502` mientras la API estaba detenida. Tras restaurar el proceso de PM2, `GET /api/perfil` volvió a devolver el `401` esperado para una solicitud sin token.
