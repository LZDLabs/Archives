import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const commandsRoot = path.resolve(__dirname, '../commands');

export async function loadCommands() {
  const commands = new Map();
  const aliases = [];
  const sources = new Map();
  const discarded = [];

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.name.endsWith('.js')) continue;

      let mod;
      try {
        mod = await import(pathToFileURL(full).href);
      } catch (error) {
        // Um arquivo com erro não deve impedir o bot inteiro de iniciar.
        console.error(`⚠️ Falha ao carregar comando ${path.relative(commandsRoot, full)}: ${error?.message || error}`);
        continue;
      }
      const raw = mod.default;
      if (!raw) continue;

      // Compatibilidade com comandos antigos que usavam { command, run }.
      const name = String(raw.name || raw.command || '').trim().toLowerCase();
      const execute = typeof raw.execute === 'function'
        ? raw.execute
        : typeof raw.run === 'function'
          ? async (context) => raw.run(context.message, { sock: context.sock, ...context })
          : null;

      if (!name || typeof execute !== 'function') continue;

      const command = { ...raw, name, execute };
      const relative = path.relative(commandsRoot, full);
      const isRootCommand = !relative.includes(path.sep);
      const existingSource = sources.get(name);

      // Comandos na raiz são os canônicos quando existe uma cópia duplicada
      // dentro de uma subpasta. Entre comandos da mesma camada, o último
      // carregado continua tendo prioridade como antes.
      if (!existingSource || (!existingSource.isRoot && isRootCommand) || (existingSource.isRoot === isRootCommand)) {
        const previous = commands.get(name);
        if (previous) discarded.push(previous);
        commands.set(name, command);
        sources.set(name, { path: relative, isRoot: isRootCommand });
      } else {
        discarded.push(command);
      }
    }
  }

  await walk(commandsRoot);

  // Os aliases vêm apenas dos comandos que realmente ficaram registrados.
  // Antes, um arquivo duplicado descartado ainda registrava os próprios
  // aliases, fazendo o nome e os aliases apontarem para versões diferentes.
  for (const command of new Set(commands.values())) {
    for (const alias of command.aliases || []) {
      const normalized = String(alias).trim().toLowerCase();
      if (normalized) aliases.push({ alias: normalized, command });
    }
  }
  // Aliases exclusivos de uma cópia descartada continuam funcionando, mas
  // apontam para a versão canônica do mesmo comando.
  for (const old of discarded) {
    const canonical = commands.get(old.name);
    for (const alias of old.aliases || []) {
      const normalized = String(alias).trim().toLowerCase();
      if (normalized && canonical) aliases.push({ alias: normalized, command: canonical });
    }
  }

  // Um alias nunca deve substituir um comando que já possui esse nome.
  // Ex.: .quiz deve usar o comando dedicado de quiz, não o alias do Arcade.
  for (const { alias, command } of aliases) {
    if (!commands.has(alias)) commands.set(alias, command);
  }

  return commands;
}
