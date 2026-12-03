# Esquilax Bet

<<<<<<< Updated upstream
Esquilax Bet es un prototipo de página web con temática de casino y apuestas. El proyecto cuenta con una página principal desde la cual el usuario puede acceder al juego Super 21 (Blackjack), además de interfaces para iniciar sesión y crear una cuenta.
=======
Proyecto universitario de casino con créditos virtuales. Incluye Super 21 (Blackjack), Ruleta Rusa, registro e inicio de sesión. Los dos juegos tienen un modo invitado sin créditos ni historial.
>>>>>>> Stashed changes

Elastic IP del proyecto: `35.171.31.215`.

<<<<<<< Updated upstream
#Tecnologías utilizadas

-HTML5: estructura de las distintas páginas del sitio.
-CSS3: diseño visual, distribución de elementos, barra de navegación y ambientación con temática de casino.
-JavaScript: navegación entre páginas, interacción con menús y funcionamiento del juego Super 21.
-Git y GitHub: control de versiones y trabajo mediante ramas.
=======
## Estructura y funcionamiento

- `index.html`: inicio, catálogo de juegos y menú de cuenta.
- `BlackJack.html` y `Ruleta.html`: vistas de los juegos.
- `Login.html` y `SignIn.html`: formularios de sesión y registro.
- `Js/`, `Css/`, `Imagenes/`: recursos de la página. Alpine.js maneja los formularios y el menú. Las consultas a la API usan `fetch()`.
- `Json/Catalogo.json`: catálogo público. `Json/Cuentas.json` es un archivo de la versión anterior y no participa en el inicio de sesión.
- `api/server.js`: API Express, validaciones de las partidas y conexión a MongoDB.

El navegador pide las vistas y llama a las rutas `/api/` desde el mismo origen. Nginx sirve los archivos web y pasa las solicitudes de la API a Express en `127.0.0.1:3000`. Express consulta MongoDB en `127.0.0.1:27017`.
>>>>>>> Stashed changes

## Base de datos y sesión

Al arrancar, Express prepara los índices de la base `esquilax_bet`. La colección `usuarios` contiene el nombre de cuenta, su hash de contraseña, su tipo, su estado y sus créditos. También guarda la partida activa cuando exista. La colección `registros` guarda el historial asociado al identificador de la cuenta.

<<<<<<< Updated upstream
Pag1_HATRED/
    Front.html
    BlackJack.html
    Login.html
    SignIn.html
    README.md

    Css/
        Front.css
        Sesion.css
        Super21.css

    Js/
        Front.js
        Sesion.js
        Super21.js

    Imagenes/
        background.png
        blackjackicon.jpg
        house-door-fill.svg
        person-circle.svg
        cards/
            BACK.png
            imágenes de las cartas utilizadas por Super 21
=======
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
| `GET /api/registros` | Cuenta activa | Muestra las 20 partidas propias más recientes. |
| `POST /api/registros` | Cuenta activa | Confirma una partida propia ya registrada por su identificador. |
| `GET /api/estadisticas` | Cuenta activa | Cuenta todas las partidas, victorias y derrotas propias. |
>>>>>>> Stashed changes

El servidor calcula el resultado y el pago. Guarda el saldo y el resultado pendiente de archivar en una sola escritura sobre el usuario. Luego archiva el registro por su identificador único. Si se interrumpe el archivado, la consulta del historial o el inicio de la siguiente partida lo reintenta.

Cada cuenta tiene una partida activa a la vez y puede retomarla al recargar. En Super 21, las victorias pagan 1,5 veces la apuesta, los empates la devuelven y en las derrotas se pierde. En Ruleta Rusa se reserva el saldo con el que empieza la ronda. Los créditos que muestra la mesa durante la ronda son provisionales y se confirman al desistir o al terminar. Desistir sin disparar devuelve el saldo inicial. El saldo máximo es de 10.000 créditos.

<<<<<<< Updated upstream
-Front.html: página principal de Esquilax Bet.
-BlackJack.html: interfaz del juego Super 21.
-Login.html: formulario de inicio de sesión.
-SignIn.html: formulario de creación de cuenta.
-Css/: contiene los estilos de las distintas páginas.
-Js/: contiene la lógica e interacciones desarrolladas en JavaScript.
-Imagenes/: contiene el fondo, iconos, imagen principal del juego y las imágenes de la baraja.
=======
## Ejecutar en AWS
>>>>>>> Stashed changes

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

<<<<<<< Updated upstream
-Barra de navegación con acceso al inicio.
-Botones para acceder a las páginas de inicio de sesión y creación de cuenta.
-Icono de usuario con un menú desplegable.
-Acceso al juego Super 21 mediante una imagen utilizada como botón.
-Diseño inspirado en un casino, utilizando tonos verde oscuro, dorado, negro y rojo.

Inicio de sesión y creación de cuenta:

El proyecto incluye páginas separadas para:

-Iniciar sesión, ingresando correo y contraseña.
-Crear una cuenta, ingresando correo y contraseña.
-Volver a la página principal.

Por el momento, estos formularios corresponden al front-end y no almacenan ni validan usuarios mediante un servidor o una base de datos.

Menú de usuario:

El icono de usuario de la barra permite mostrar u ocultar un pequeño menú mediante JavaScript. Actualmente informa que es necesario iniciar sesión para acceder a la cuenta.

La estructura está preparada para que posteriormente este espacio pueda mostrar información del usuario, saldo u otras opciones relacionadas con la cuenta.

Super 21 / Blackjack:

El proyecto incorpora un juego funcional de Super 21 desarrollado en JavaScript.

Entre sus funciones se encuentran:

Creación de una baraja de 52 cartas.
Mezcla aleatoria de la baraja.
Reparto inicial de cartas al jugador y al dealer.
Carta oculta del dealer.
Cálculo automático del valor de cada mano.
Tratamiento del As como 11 o 1 dependiendo del puntaje.
Opción Pedir para recibir una nueva carta.
Opción Plantar para terminar el turno del jugador.
El dealer solicita cartas automáticamente mientras tenga menos de 17 puntos.
Comparación de puntajes para determinar victoria, derrota o empate.
Visualización de las cartas mediante imágenes.
Presentación del resultado de la partida en pantalla.

=======
Las pruebas realizadas en la URL pública deben anotarse aquí antes de entregar.
Verificado localmente con MongoDB: registro y login, JWT rechazado cuando falta o no es válido, permisos de administrador, privacidad del historial, liquidación sin pagos duplicados, estadísticas completas y recuperación de saldo y partida al reiniciar Express.
>>>>>>> Stashed changes
