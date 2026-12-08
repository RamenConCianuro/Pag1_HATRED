// Los códigos internos se conservan para retomar partidas anteriores.
const laminas = {
    brote:"ficha", naranja:"dados", higo:"monedas", mora:"rubi",
    flor:"rueda", luna:"medallon", farol:"farol"
};
function rutaSimbolo(id) {
    return "Imagenes/Gabinete/" + laminas[id] + ".webp";
}
function ilustrar(id, imagen) {
    imagen.src = rutaSimbolo(id);
    imagen.alt = simbolos[id].nombre;
    imagen.draggable = false;
}
