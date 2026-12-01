// Solo Windows: averigua que programa esta escuchando en un puerto, para poder decir
// "lo usa node.exe (PID 1234)" y dar el comando exacto para cerrarlo.
//
// Usa dos comandos de consulta que vienen con Windows:
// - `netstat -ano`: lista las conexiones con el numero de proceso (PID) de cada una
// - `tasklist /FO CSV /NH`: lista los programas abiertos con su PID
// No dependemos de palabras como "LISTENING", porque en algunos Windows salen traducidas.

import type { CommandRunner } from './run.js';

export interface PortOwner {
  pid: number;
  name: string | null; // ej: 'node.exe' (null si no se pudo averiguar)
}

// Nombres de programa que mostramos: letras, numeros, espacios, puntos, guiones (ej: 'Code - Insiders.exe')
const SAFE_NAME = /^[\w .()-]{1,60}$/;

export function findPortOwner(port: number, run: CommandRunner): PortOwner | null {
  const netstat = run('netstat', ['-ano']);
  if (!netstat.ok) return null;

  const pid = findListeningPid(netstat.stdout, port);
  if (pid === null) return null;

  return { pid, name: findProcessName(run, pid) };
}

// Un renglon de netstat se ve asi (las columnas pueden tener mas o menos espacios):
//   TCP    0.0.0.0:5173    0.0.0.0:0    LISTENING    1234
// Es un puerto "escuchando" cuando la direccion remota es 0.0.0.0:0 o [::]:0 (nadie conectado aun).
export function findListeningPid(netstatOutput: string, port: number): number | null {
  for (const line of netstatOutput.split(/\r?\n/)) {
    const columns = line.trim().split(/\s+/);
    const [proto, local, remote] = columns;
    const pid = Number(columns[columns.length - 1]);

    const isListening = remote === '0.0.0.0:0' || remote === '[::]:0';
    if (proto === 'TCP' && local?.endsWith(`:${port}`) && isListening && Number.isInteger(pid)) {
      return pid;
    }
  }
  return null;
}

// tasklist en formato CSV: "node.exe","1234","Console","1","45.000 KB"
function findProcessName(run: CommandRunner, pid: number): string | null {
  const tasklist = run('tasklist', ['/FO', 'CSV', '/NH']);
  if (!tasklist.ok) return null;

  for (const line of tasklist.stdout.split(/\r?\n/)) {
    const [name, linePid] = line.split('","').map((field) => field.replace(/^"|"$/g, ''));
    if (Number(linePid) === pid && name && SAFE_NAME.test(name)) {
      return name;
    }
  }
  return null;
}
