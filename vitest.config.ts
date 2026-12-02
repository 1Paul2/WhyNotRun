// Configuracion de Vitest (los tests).
//
// testTimeout: varios tests ejecutan el CLI de verdad, y este a su vez consulta git, npm, docker...
// En los servidores de Windows de GitHub eso a veces tarda mas de 10 segundos, y el limite por
// defecto de Vitest (5 segundos) hacia fallar tests que estaban bien. 30 segundos es el mismo
// limite que esos tests ya le ponen a cada ejecucion del CLI.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30_000,
  },
});
