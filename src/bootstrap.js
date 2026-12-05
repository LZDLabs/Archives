import 'dotenv/config';
import fs from 'node:fs';
import { initializeSupabasePersistence, syncToSupabase } from './services/supabase-persistence.js';

const lockPath = `/tmp/togi-bot-${typeof process.getuid === 'function' ? process.getuid() : 'user'}.lock`;
let ownsLock = false;

function acquireLock() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      fs.writeFileSync(fd, String(process.pid));
      fs.closeSync(fd);
      ownsLock = true;
      return;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;

      let existingPid = 0;
      try {
        existingPid = Number(fs.readFileSync(lockPath, 'utf8').trim());
      } catch {}

      if (existingPid > 0) {
        try {
          process.kill(existingPid, 0);
          console.error(`❌ Já existe uma instância do Togi rodando (PID ${existingPid}).`);
          process.exit(73);
        } catch (checkError) {
          if (checkError?.code === 'EPERM') {
            console.error(`❌ Já existe uma instância do Togi rodando (PID ${existingPid}).`);
            process.exit(73);
          }
        }
      }

      try { fs.unlinkSync(lockPath); } catch {}
    }
  }

  throw new Error('Não foi possível adquirir o lock de instância do Togi.');
}

function releaseLock() {
  if (!ownsLock) return;
  try {
    const pid = Number(fs.readFileSync(lockPath, 'utf8').trim());
    if (pid === process.pid) fs.unlinkSync(lockPath);
  } catch {}
  ownsLock = false;
}

acquireLock();
process.once('exit', releaseLock);
// Envia o estado final ao Supabase antes de encerrar (deploy/restart),
// para não perder o que mudou desde a última sincronização periódica.
async function shutdown(code) {
  try {
    await Promise.race([syncToSupabase(), new Promise(resolve => setTimeout(resolve, 8000))]);
  } catch {}
  releaseLock();
  process.exit(code);
}
process.once('SIGINT', () => { void shutdown(130); });
process.once('SIGTERM', () => { void shutdown(143); });

await initializeSupabasePersistence();
await import('./index.js');
