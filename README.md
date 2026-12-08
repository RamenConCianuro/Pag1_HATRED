# Esquilax Bet

Proyecto universitario de casino con créditos virtuales. La portada incluye Super 21, Ruleta Rusa, Dados, Ruleta Americana y Gabinete de Ámbar.

Elastic IP del proyecto: `35.171.31.215`.

## Estructura y funcionamiento

- `index.html`: inicio, catálogo de juegos y menú de cuenta.
- `BlackJack.html`, `Ruleta.html` (Ruleta Rusa), `Dados.html` y `RuletaAmericana.html`: vistas de los juegos.
- `Login.html` y `SignIn.html`: formularios de sesión y registro.
- `Js/`, `Css/`, `Imagenes/`: recursos de la página. Alpine.js maneja los formularios y el menú. Las consultas a la API usan `fetch()`.
- `Json/Catalogo.json`: catálogo público de juegos.
- `api/server.js`: API Express, validaciones de las partidas y conexión a MongoDB.

El navegador pide las vistas y llama a las rutas `/api/` desde el mismo origen. Nginx sirve los archivos web y pasa las solicitudes de la API a Express en `127.0.0.1:3000`. Express consulta MongoDB en `127.0.0.1:27017`.

## Base de datos y sesión

Al arrancar, Express prepara los índices de la base `esquilax_bet`. La colección `usuarios` contiene el nombre de cuenta, su hash de contraseña, su tipo, su estado y sus créditos. También guarda la partida activa cuando exista. La colección `registros` guarda el historial asociado al identificador de la cuenta.

Las cinco mesas ofrecen práctica libre sin sesión. Con sesión, la API decide los resultados y administra el saldo.

Las cuentas nuevas son de tipo `jugador` y reciben 1.000 créditos. Un administrador solo puede editar su propio saldo. Para habilitar una cuenta administradora, primero regístrala y después cambia su campo `tipo` a `admin` en MongoDB. El registro público siempre crea jugadores.

El inicio de sesión devuelve un JWT firmado que dura dos horas. El navegador lo guarda y lo envía como `Authorization: Bearer <token>`. Express verifica que el token sea válido y que la cuenta esté activa antes de atender cada ruta protegida.

## Rutas

| Método y ruta | Acceso | Función |
|---|---|---|
| `POST /api/registro` | Público | Crea una cuenta con contraseña protegida mediante bcrypt. |
| `POST /api/login` | Público | Comprueba las credenciales y emite el JWT. |
| `GET /api/operaciones/:id` | Cuenta activa | Consulta si la operación propia está liquidada y devuelve su resultado. |
| `POST /api/logout` | JWT de la sesión | Revoca ese token hasta su vencimiento. Devuelve 200 al confirmar y 401 si el token ya es inválido. |
| `GET /api/perfil` | Cuenta activa | Devuelve el perfil y el saldo de la cuenta. |
| `PUT /api/perfil/creditos` | Administrador | Cambia su saldo propio cuando no juega. |
| `GET /api/partidas/actual` | Cuenta activa | Recupera la partida en curso, la última partida cerrada, el saldo disponible y la revisión de estado. |
| `POST /api/partidas` | Cuenta activa | Inicia o retoma el juego y descuenta la apuesta una vez. |
| `POST /api/partidas/accion` | Cuenta activa | Ejecuta una acción y liquida la partida si termina. |
| `POST /api/dados/lanzar` | Cuenta activa | Recibe `operacion`, apuesta y predicción, sortea dos dados y registra el resultado y el saldo. |
| `POST /api/ruleta-americana/giro` | Cuenta activa | Recibe `operacion` y las fichas de la mesa (`apuestas: [{clave, monto}]`), descuenta la apuesta, sortea una de las 38 casillas y paga en una sola escritura. |
| `GET /api/registros` | Cuenta activa | Muestra las 20 partidas propias más recientes. |
| `POST /api/registros` | Cuenta activa | Confirma una partida propia ya registrada por su identificador. |
| `GET /api/estadisticas` | Cuenta activa | Cuenta todas las partidas, victorias y derrotas propias. |

El servidor calcula el resultado y el pago. Guarda el saldo y el resultado pendiente de archivar en una sola escritura sobre el usuario. Luego archiva el registro por su identificador único. Si se interrumpe el archivado, la consulta del historial o el inicio de la siguiente partida lo reintenta.

Cada cuenta tiene una partida activa a la vez y puede retomarla al recargar. En Super 21, las victorias pagan 1,5 veces la apuesta, los empates la devuelven y en las derrotas se pierde. En Ruleta Rusa se reserva el saldo con el que empieza la ronda. Los créditos que muestra la mesa durante la ronda son provisionales y se confirman al desistir o al terminar. Desistir sin disparar devuelve el saldo inicial. El saldo máximo es de 10.000 créditos.

## Gabinete de Ámbar

Abre Gabinete de Ámbar desde la portada o búscalo por “tragaperras”. Cada línea cuesta 10 créditos. En práctica libre cada giro muestra su premio en puntos. La vista es `GabineteDeAmbar.html`. Las partidas guardadas con el nombre anterior pueden retomarse. Con una sesión iniciada, Express procesa los giros y las cartas, y MongoDB conserva la partida y el saldo.

La animación completa viene seleccionada. En Cómo jugar puedes alternar al modo suave. Tres, cuatro o cinco faroles activan uno, dos o tres intentos de bonus. Los giros son automáticos y cada salida, situada en una esquina, consume un intento. Al doblar, la mesa muestra una carta descubierta junto a cuatro reversos de Super 21. Al elegir se revela primero tu carta y luego las otras tres. Solo la elegida determina el premio.

Para publicar esta versión, descomprime el proyecto completo en la carpeta de la aplicación. Express carga las reglas desde `../Js/JardinLunar/reglas.js`, por lo que `api/` y `Js/` deben quedar al mismo nivel. Copia los recursos públicos a la raíz estática de Nginx y reinicia la API. El único JavaScript en `api/` es `server.js`. Usa la configuración de entorno de tu instancia.

## Ruleta Americana

La mesa tiene 38 casillas (0 a 36 y 00, que internamente es el 37). Con cuenta, el servidor valida cada apuesta contra la mesa, sortea con `randomInt(38)`, calcula el pago (pleno 35, división 17, calle 11, cuadro 8, seisena 5, docena y columna 2, apuestas simples 1; el 0 y el 00 no cuentan en las apuestas exteriores) y guarda saldo y registro igual que los otros juegos. El navegador solo anima la bola hasta la casilla recibida. En práctica puedes colocar fichas libremente. La mesa muestra la ganancia neta del giro y el historial local.

## Dados y práctica libre

En Dados se elige paridad, suma exacta o un doble. Con sesión se admiten apuestas enteras de 100 a 5.000 créditos dentro del saldo. El servidor calcula el resultado. Al alcanzar el límite de saldo, la mesa indica qué premio se acreditó. En las cinco mesas los invitados pueden repetir las rondas sin consumir créditos. En Super 21 y Dados el importe de referencia solo determina los puntos del resultado. En Ruleta Rusa la ganancia de práctica se expresa por unidad jugada.

## Ejecutar en AWS

1. Actualiza en EC2 la rama con el frontend y la API de esta versión.
2. Entra a `/home/ubuntu/Pag1_HATRED/api` y ejecuta `npm ci`.
3. Si todavía no existe `.env`, copia `.env.example` a `.env` y configura un `JWT_SECRET` largo y aleatorio. Mantén el archivo fuera de Git y aplica `chmod 600 .env`.
4. Con MongoDB activo, ejecuta `npm start` desde `api/` para comprobar el arranque. Detén esa instancia de prueba antes de iniciar PM2.
5. Desde `api/`, inicia la API con `pm2 start server.js --name esquilax-api`. Si ese proceso ya existe, usa `pm2 restart esquilax-api`. Para recuperar el proceso tras reiniciar la instancia, ejecuta `pm2 startup`, sigue sus instrucciones y ejecuta `pm2 save`.
6. Comprueba que Nginx reenvíe las rutas `/api/` a Express conservando ese prefijo, y que los archivos privados queden fuera del directorio público. Publica los HTML y las carpetas `Css/`, `Js/`, `Imagenes/`, `Json/` y `Vendor/` en la raíz estática de Nginx. Mantén `api/` en la ruta privada de PM2. El proxy debe conservar el prefijo, por ejemplo `location /api/ { proxy_pass http://127.0.0.1:3000; }`. Mantén MongoDB y Express en interfaces locales.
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

Comprobación posterior al despliegue: abre la URL pública, registra una cuenta y verifica el saldo después de una jugada de Dados. Para comprobar la ruta de Nginx desde EC2, ejecuta `curl -i http://127.0.0.1/api/perfil` con la cabecera Host de tu sitio si usas un dominio. La respuesta esperada sin sesión es JSON con HTTP 401. Confirma el servicio con `sudo nginx -t`, `systemctl is-active mongod nginx` y `pm2 status`.
Verificado localmente con MongoDB: registro y login, JWT rechazado cuando falta o no es válido, permisos de administrador, privacidad del historial, liquidación sin pagos duplicados, estadísticas completas y recuperación de saldo y partida al reiniciar Express.

También se verificaron en Chromium las cinco mesas en práctica y con sesión, el cierre del reglamento al pulsar fuera, el giro de los dados, la revelación de la carta oculta, las cartas sucesivas del dealer, el bonus de cuatro esquinas y el tope de saldo. Las pruebas se ejecutaron en local con Express y MongoDB.


## Apuestas, acceso y cierre de sesión

Dados y Ruleta Americana envían una clave de operación de 32 caracteres hexadecimales en el campo `operacion`. La solicitud se conserva por cuenta, mesa y operación en el almacenamiento local. Después de una interrupción o un conflicto ambiguo, la mesa consulta primero el recibo. Si no existe, conserva la solicitud y solo la reenvía mediante Reintentar apuesta, con confirmación del usuario y la misma clave. Consultar operación no realiza apuestas. La mesa vuelve a admitir apuestas cuando confirma el saldo actual. Un recibo guardado permite recuperar el resultado sin repetir su animación. Tras cuatro reintentos automáticos queda disponible la consulta manual.

El login cuenta hasta cinco intentos por cuenta y origen y hasta 120 fallos por origen, con un techo separado de 1.200 solicitudes por origen en cada ventana fija de quince minutos. Un login válido reinicia el contador de esa combinación. Al superar un límite, la API responde 429 con Retry-After. La sesión se elimina del navegador incluso si falta conexión. La revocación remota solo queda confirmada si la API responde.

En EC2 con un único Nginx frente a Express, añade `proxy_set_header X-Forwarded-For $remote_addr;` dentro de `location /api/`. Express escucha en loopback y confía en el proxy local. Si hay otro balanceador delante, configura primero la identificación de clientes en Nginx con los proxies de confianza de esa instalación.

Publica los HTML y los scripts versionados junto con la API. Configura Nginx para que las respuestas HTML (incluida la portada en /) lleven `Cache-Control: no-cache`, de modo que el navegador revalide el documento. Comprueba la cabecera con `curl -I` contra la URL pública de la portada y de Dados.html. Recarga las pestañas que seguían abiertas durante el despliegue.


## Sincronización de partidas y créditos

`revisionMesa` es un contador por cuenta: aumenta en la misma escritura de MongoDB que cambia el saldo o el turno, incluso si el saldo no cambia. El perfil, las respuestas de las acciones y `/api/partidas/actual` incluyen su valor. Las cuentas que no lo tengan se leen como revisión 0 y lo adquieren en su primera modificación; no se requiere migración para las cuentas creadas por versiones anteriores. No reinicies ni modifiques este contador al administrar el saldo.

Las cinco mesas consultan el estado autorizado al recibir avisos de otras pestañas, recuperar el foco o reconectar. Las respuestas de revisiones anteriores no sustituyen el saldo confirmado. Super 21, Ruleta Rusa y Gabinete de Ámbar reconcilian también el identificador y turno de su partida. Una animación local en curso finaliza antes de reconciliar su mesa; una consulta no inicia giros ni ejecuta jugadas. En Ruleta Rusa y Gabinete, si se detecta una ronda ajena a la pestaña que aún requiere una acción automática (giro inicial o bonus), se ofrece retomar expresamente la partida.

Publica esta API y todos los recursos versionados conjuntamente, recarga las pestañas antiguas y comprueba con dos pestañas que el turno y el saldo se actualizan al terminar una partida. Comprueba además que una respuesta de jugada anterior no reemplaza una revisión posterior.

## Verificación de entrega y pruebas reproducibles

Base de esta revisión: Pag1_HATRED(20261208-001934).zip. La revisión se hizo con las copias de trabajo incluidas en ese archivo. La rama local rama-tomas tenía cambios sin confirmar y archivos sin seguimiento, incluidos Vendor/, Js/Mesa.js y Js/JardinLunar/reglas.js. Este último también es una dependencia de arranque de Express. Si el despliegue se hace con Git, confirma que esos archivos y la versión revisada de api/server.js estén en el commit que usarás en EC2.

Las colecciones adicionales son sesionesRevocadas (huella de sesión cerrada y caducidad) e intentosLogin (contadores y expiración). Ambas tienen índices de expiración. El servidor toma JWT_SECRET de su entorno.

### Prueba de aceptación

Con Node 18 o posterior, desde la raíz privada del proyecto, ejecuta contra tu instalación de pruebas:

```sh
node pruebas/aceptacion.cjs http://127.0.0.1:3000
```

Sustituye el último argumento por la URL pública HTTPS para repetir la misma prueba a través de Nginx. El script crea dos jugadores de prueba, liquida una apuesta con créditos virtuales y cierra ambas sesiones. El historial y los dos usuarios quedan en la base. El proceso termina con código 0 si todas las comprobaciones pasan.

- Verifica registro válido, inválido y duplicado; login válido e incorrecto; las 12 rutas internas sin JWT y con JWT inválido; revocación individual; aislamiento de recibos, saldo e historial; rechazo de la edición de créditos por un jugador.
- Para comprobar la caducidad desde la web, inicia sesión con una cuenta de prueba, déjala abierta durante más de dos horas y vuelve a abrir su perfil. En la pestaña Red del navegador comprueba el 401 de la API y vuelve a iniciar sesión.
- Para comprobar persistencia en EC2, juega con la cuenta de prueba y anota su saldo y el último registro. Reinicia solo Express con `pm2 restart esquilax-api` (ajusta el nombre al proceso existente). Vuelve a consultar perfil e historial. Deben coincidir.
- Abre desde otro equipo la URL pública y completa registro, login, partida y consulta del saldo. Comprueba que los HTML, Vendor y las imágenes cargan y que la petición a /api/perfil responde en ese mismo origen. En EC2, verifica la configuración activa de Nginx y que los puertos de Express y MongoDB solo estén disponibles dentro del servidor. Comprueba también el grupo de seguridad de AWS.

### Resultados observados en local

Se utilizó MongoDB con datos temporales y el código del ZIP. Las 12 rutas internas devolvieron 401 en los 36 casos sin token, con token inválido y con token vencido. Se verificaron hash bcrypt, validez del JWT durante dos horas, rechazo a un jugador que intentó modificar créditos y aislamiento entre dos cuentas. Se reinició Express y permanecieron tanto los 875 créditos como la partida de 125. Se comprobaron liquidaciones y se probaron las ocho vistas en Chromium a 390 y 1280 píxeles de ancho. El flujo de registro, login, jugada de Dados y consulta de saldo e historial funcionó mediante un proxy local del mismo origen. Las dependencias usadas coincidían en versión con el lockfile; la prueba local no incluyó una descarga limpia del registro npm. Pendientes en EC2: npm ci, MongoDB, Nginx, PM2, Elastic IP y comprobación desde la URL pública.

### Datos para Canvas

| Campo | Dato |
|---|---|
| Proyecto | Esquilax Bet, casino de créditos virtuales |
| Elastic IP declarada en este proyecto | 35.171.31.215 (comprobar asociación en AWS) |
| Repositorio configurado en Git | https://github.com/RamenConCianuro/Pag1_HATRED |
| URL pública | Completar con la URL comprobada tras el despliegue |
| Integrantes | Completar con los nombres oficiales del grupo |
