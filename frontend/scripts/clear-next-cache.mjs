// Borra el contenido de .next/cache sin intentar remover el directorio
// (Nixpacks monta .next/cache como Docker cache volume — rm -rf falla sobre el mount point)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const cacheDir = path.join(process.cwd(), '.next', 'cache');
try {
  execFileSync('find', [cacheDir, '-mindepth', '1', '-delete'], { stdio: 'pipe' });
  console.log('Cache limpiado.');
} catch {
  console.log('Cache no existe o no fue posible limpiar, continuando...');
}
