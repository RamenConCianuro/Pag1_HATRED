// Ejecutar contra una instalación de pruebas. Crea dos jugadores y usa créditos virtuales.
const assert = require('node:assert/strict');
const {randomUUID, randomBytes} = require('node:crypto');
const base = process.argv[2];
if (!base) throw new Error('Indica la URL de la instalación de pruebas.');
const rutas = [
    ['GET','perfil'], ['PUT','perfil/creditos'], ['POST','logout'],
    ['GET','partidas/actual'], ['POST','partidas'], ['POST','partidas/accion'],
    ['POST','dados/lanzar'], ['POST','ruleta-americana/giro'], ['GET','registros'],
    ['POST','registros'], ['GET','estadisticas'], ['GET','operaciones/'+'0'.repeat(32)]
];
async function pedir(metodo, ruta, codigo, token, datos) {
    const headers = {'Content-Type':'application/json'};
    if (token) headers.Authorization = 'Bearer '+token;
    const respuesta = await fetch(new URL('/api/'+ruta, base), {
        method: metodo, headers, body: JSON.stringify(datos), signal: AbortSignal.timeout(15000)
    });
    assert.equal(respuesta.status,codigo,metodo+' '+ruta);
    return respuesta.json();
}
async function cuenta() {
    const datos = {usuario:'Prueba-'+randomUUID(), clave:randomBytes(18).toString('hex')};
    await pedir('POST','registro',201,null,datos);
    await pedir('POST','registro',409,null,datos);
    await pedir('POST','login',401,null,{...datos,clave:'incorrecta'});
    return (await pedir('POST','login',200,null,datos)).token;
}
async function probar() {
    await pedir('POST','registro',400,null,{usuario:'a',clave:''});
    const a = await cuenta(), b = await cuenta();
    for (const [metodo,ruta] of rutas) {
        await pedir(metodo,ruta,401);
        await pedir(metodo,ruta,401,'jwt-invalido');
    }
    const ap = {modo:'parity',prediccion:'par',apuesta:100,operacion:randomBytes(16).toString('hex')};
    const dado = await pedir('POST','dados/lanzar',200,a,ap);
    const repetida = await pedir('POST','dados/lanzar',200,a,ap);
    assert.deepEqual(repetida.dados,dado.dados);
    assert.equal(repetida.creditos,dado.creditos);
    const registros = await pedir('GET','registros',200,a);
    assert.equal(registros.length,1);
    assert.equal((await pedir('GET','perfil',200,a)).creditos,registros[0].saldoFinal);
    assert.equal((await pedir('GET','registros',200,b)).length,0);
    assert.equal((await pedir('GET','operaciones/'+ap.operacion,200,b)).liquidada,false);
    await pedir('POST','registros',404,b,{id:registros[0]._id});
    await pedir('PUT','perfil/creditos',403,b,{creditos:100});
    for(const t of [a,b]) {
        await pedir('POST','logout',200,t,{});
        await pedir('GET','perfil',401,t);
    }
    console.log('Correcto: registro, login, rutas protegidas, saldo, repetición, privacidad y logout.');
}
probar().catch(error=>{console.error(error.message);process.exitCode=1;});
