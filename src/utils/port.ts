// Revisa si un puerto de esta computadora ya esta en uso.
//
// En vez de intentar "ocupar" el puerto nosotros, intentamos CONECTARNOS a el: si algo responde,
// es que hay un programa escuchando ahi. Asi no interferimos con nada y no hacen falta permisos.
// Probamos con 127.0.0.1 (IPv4) y con ::1 (IPv6), porque Vite y Node a veces usan solo uno de los dos.

import { connect } from 'node:net';

export type PortChecker = (port: number) => Promise<boolean>;

export async function isPortInUse(port: number, timeoutMs = 500): Promise<boolean> {
  return (await canConnect('127.0.0.1', port, timeoutMs)) || (await canConnect('::1', port, timeoutMs));
}

function canConnect(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const finish = (connected: boolean) => {
      socket.destroy(); // cerramos enseguida: solo queriamos saber si alguien respondia
      resolve(connected);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false)); // ej: ECONNREFUSED = no hay nadie escuchando
  });
}
