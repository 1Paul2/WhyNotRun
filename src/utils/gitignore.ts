// Revisa si un archivo de la carpeta raiz queda ignorado por las reglas de un .gitignore.
//
// Es una version simplificada de las reglas de Git, suficiente para archivos como .env:
// - '#' es un comentario y los renglones vacios no cuentan
// - '*' es cualquier texto (incluso vacio) y '?' es un solo caracter
// - '!' adelante vuelve a incluir un archivo que una regla anterior ignoraba
// - las reglas que terminan en '/' son solo para carpetas, asi que no aplican a un archivo
// No mira otros .gitignore de subcarpetas ni la configuracion global de Git.

export function isIgnored(fileName: string, gitignoreLines: string[]): boolean {
  let ignored = false;

  for (const raw of gitignoreLines) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.endsWith('/')) {
      continue;
    }

    const negated = line.startsWith('!');
    // '/.env' significa "solo en la raiz": como solo revisamos archivos de la raiz, es igual a '.env'
    const pattern = (negated ? line.slice(1) : line).replace(/^\//, '');

    if (pattern.includes('/')) {
      continue; // reglas para subcarpetas (ej: 'config/.env'): no aplican a la raiz
    }
    if (patternToRegex(pattern).test(fileName)) {
      ignored = !negated; // la ultima regla que coincide es la que manda
    }
  }
  return ignored;
}

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern
    .split('')
    .map((char) => {
      if (char === '*') return '.*';
      if (char === '?') return '.';
      return char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return new RegExp(`^${escaped}$`);
}
