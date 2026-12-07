# Esquilax Bet

Proyecto universitario de casino con créditos virtuales. Incluye Super 21 (Blackjack), Ruleta Rusa, registro e inicio de sesión. Los dos juegos tienen un modo invitado sin créditos ni historial.

Elastic IP del proyecto: `35.171.31.215`.

## Estructura y funcionamiento

- `index.html`: inicio, catálogo de juegos y menú de cuenta.
- `BlackJack.html`, `Ruleta.html` (Ruleta Rusa), `Dados.html` y `RuletaAmericana.html`: vistas de los juegos.
- `Login.html` y `SignIn.html`: formularios de sesión y registro.
- `Js/`, `Css/`, `Imagenes/`: recursos de la página. Alpine.js maneja los formularios y el menú. Las consultas a la API usan `fetch()`.
- `Json/Catalogo.json`: catálogo público. `Json/Cuentas.json` es un archivo de la versión anterior y no participa en el inicio de sesión.
- `api/server.js`: API Express, validaciones de las partidas y conexión a MongoDB.

El navegador pide las vistas y llama a las rutas `/api/` desde el mismo origen. Nginx sirve los archivos web y pasa las solicitudes de la API a Express en `127.0.0.1:3000`. Express consulta MongoDB en `127.0.0.1:27017`.

## Base de datos y sesión

Al arrancar, Express prepara los índices de la base `esquilax_bet`. La colección `usuarios` contiene el nombre de cuenta, su hash de contraseña, su tipo, su estado y sus créditos. También guarda la partida activa cuando exista. La colección `registros` guarda el historial asociado al identificador de la cuenta.

Las cuentas nuevas son de tipo `jugador` y reciben 1.000 créditos. Un administrador solo puede editar su propio saldo. Para habilitar una cuenta administradora, primero regístrala y después cambia su campo `tipo` a `admin` en MongoDB. El registro público siempre crea jugadores.

El inicio de sesión devuelve un JWT firmado que dura dos horas. El navegador lo guarda y lo envía como `Authorization: Bearer <token>`. Express verifica que el token sea válido y que la cuenta esté activa antes de atender cada ruta protegida.

## Rutas

| Método y ruta | Acceso | Función |
|---|---|---|
| `POST /api/registro` | Público | Crea una cuenta con contraseña protegida mediante bcrypt. |
| `POST /api/login` | Público | Comprueba las credenciales y emite el JWT. |
| `GET /api/perfil` | Cuenta activa | Devuelve el perfil y el saldo de la cuenta. |
| `PUT /api/perfil/creditos` | Administrador | Cambia su saldo propio cuando no juega. |
| `GET /api/partidas/actual` | Cuenta activa | Recupera la partida en curso y el saldo disponible. |
| `POST /api/partidas` | Cuenta activa | Inicia o retoma el juego y descuenta la apuesta una vez. |
| `POST /api/partidas/accion` | Cuenta activa | Ejecuta una acción y liquida la partida si termina. |
| `POST /api/ruleta-americana/giro` | Cuenta activa | Recibe las fichas de la mesa (`apuestas: [{clave, monto}]`), descuenta la apuesta, sortea una de las 38 casillas y paga en una sola escritura. |
| `GET /api/registros` | Cuenta activa | Muestra las 20 partidas propias más recientes. |
| `POST /api/registros` | Cuenta activa | Confirma una partida propia ya registrada por su identificador. |
| `GET /api/estadisticas` | Cuenta activa | Cuenta todas las partidas, victorias y derrotas propias. |

El servidor calcula el resultado y el pago. Guarda el saldo y el resultado pendiente de archivar en una sola escritura sobre el usuario. Luego archiva el registro por su identificador único. Si se interrumpe el archivado, la consulta del historial o el inicio de la siguiente partida lo reintenta.

Cada cuenta tiene una partida activa a la vez y puede retomarla al recargar. En Super 21, las victorias pagan 1,5 veces la apuesta, los empates la devuelven y en las derrotas se pierde. En Ruleta Rusa se reserva el saldo con el que empieza la ronda. Los créditos que muestra la mesa durante la ronda son provisionales y se confirman al desistir o al terminar. Desistir sin disparar devuelve el saldo inicial. El saldo máximo es de 10.000 créditos.

## Ruleta Americana

La mesa tiene 38 casillas (0 a 36 y 00, que internamente es el 37). Con cuenta, el servidor valida cada apuesta contra la mesa, sortea con `randomInt(38)`, calcula el pago (pleno 35, división 17, calle 11, cuadro 8, seisena 5, docena y columna 2, apuestas simples 1; el 0 y el 00 no cuentan en las apuestas exteriores) y guarda saldo y registro igual que los otros juegos. El navegador solo anima la bola hasta la casilla recibida. En modo invitado se juega con 1000 puntos demo y el sorteo es local, sin créditos ni historial.

## Ejecutar en AWS

1. Actualiza en EC2 la rama con el frontend y la API de esta versión.
2. Entra a `/home/ubuntu/Pag1_HATRED/api` y ejecuta `npm ci`.
3. Si todavía no existe `.env`, copia `.env.example` a `.env` y configura un `JWT_SECRET` largo y aleatorio. Mantén el archivo fuera de Git y aplica `chmod 600 .env`.
4. Con MongoDB activo, ejecuta `npm start` desde `api/` para comprobar el arranque. Detén esa instancia de prueba antes de iniciar PM2.
5. Desde `api/`, inicia la API con `pm2 start server.js --name esquilax-api`. Si ese proceso ya existe, usa `pm2 restart esquilax-api`. Para recuperar el proceso tras reiniciar la instancia, ejecuta `pm2 startup`, sigue sus instrucciones y ejecuta `pm2 save`.
6. Comprueba que Nginx reenvíe las rutas `/api/` a Express conservando ese prefijo, y que los archivos privados solo sean accesibles al usuario que ejecuta el servicio. Mantén MongoDB y Express en interfaces locales.
7. Abre la URL pública y comprueba el flujo desde el navegador. Usa HTTPS para enviar credenciales en el sitio público.

## Pruebas de aceptación

| Prueba | Resultado esperado |
|---|---|
| Registrar una cuenta y entrar con su contraseña. Intentar una cuenta duplicada o una contraseña incorrecta. | El registro y el login válidos funcionan. Los datos inválidos se rechazan. |
| Abrir una ruta protegida sin sesión, con token inválido o con token vencido. | La API responde `401`. |
| Probar la edición de créditos con un jugador y con un administrador. | El jugador recibe `403`. El administrador puede editar su saldo propio sin partida en curso. |
| Abrir dos cuentas y comparar su perfil e historial. | Cada cuenta ve únicamente sus datos. |
| Apostar en Super 21, recargar, continuar y terminar. | Se recupera la partida. El saldo y el historial coinciden con el resultado. |
| Iniciar una ronda de Ruleta, desistir sin disparar y luego jugar otra ronda. | La primera devuelve el saldo. La segunda aplica las reglas del juego según el resultado. |
| Volver a consultar el perfil y el historial después de reiniciar Express. | MongoDB conserva los datos. |
| Repetir registro, login y una partida desde la URL publicada. | La página y las rutas `/api/` funcionan a través de Nginx. |

Las pruebas realizadas en la URL pública deben anotarse aquí antes de entregar.
Verificado localmente con MongoDB: registro y login, JWT rechazado cuando falta o no es válido, permisos de administrador, privacidad del historial, liquidación sin pagos duplicados, estadísticas completas y recuperación de saldo y partida al reiniciar Express.
