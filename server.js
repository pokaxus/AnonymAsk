const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const os = require('os');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name in interfaces) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) return iface.address;
        }
    }
}
const urlJuego = `http://${getLocalIP()}:3000/mobile.html`;

let jugadores = 0;
let preguntas = [];
let respuestas = [];
let actual = 0;
let historial = [];

io.on('connection', (socket) => {
    socket.emit('mostrar_qr', urlJuego);

    socket.on('join', (name) => { 
        jugadores++; 
        io.emit('new_player', name); 
    });

    socket.on('empezar', () => io.emit('pedir_preguntas'));

    socket.on('enviar_pregunta', (p) => {
        preguntas.push(p);
        if (preguntas.length === jugadores) io.emit('mostrar_pregunta', preguntas[0]);
    });

    socket.on('enviar_respuesta', (r) => {
        respuestas.push(r);
        if (respuestas.length === jugadores) {
            let p = preguntas[actual];
            let detalles = "";

            if (p.tipo === 'numerico') {
                let media = respuestas.reduce((a, b) => Number(a) + Number(b), 0) / jugadores;
                detalles = `Media: ${media.toFixed(2)}`;
            } else if (p.tipo === 'texto') {
                detalles = `<ul>${respuestas.map(res => `<li>${res}</li>`).join('')}</ul>`;
            } else {
                let conteo = {};
                respuestas.forEach(res => conteo[res] = (conteo[res] || 0) + 1);
                detalles = Object.keys(conteo).map(k => `${k}: ${Math.round((conteo[k]/jugadores)*100)}%`).join('<br>');
            }

            historial.push({ pregunta: p.texto, respuestas: [...respuestas] });
            io.emit('resultado', { p: p.texto, detalles });
            
            respuestas = [];
            actual++;
            
            setTimeout(() => {
                if (actual < preguntas.length) {
                    io.emit('mostrar_pregunta', preguntas[actual]);
                } else {
                    fs.writeFileSync('historial.json', JSON.stringify(historial, null, 2));
                    io.emit('fin');
                }
            }, 5000);
        }
    });
});

server.listen(3000, '0.0.0.0', () => {
    console.log(`Servidor listo en http://${getLocalIP()}:3000`);
});