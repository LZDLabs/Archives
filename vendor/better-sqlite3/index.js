'use strict';

const { DatabaseSync } = require('node:sqlite');

// Compatibilidade com o better-sqlite3 usando o node:sqlite nativo.
// O node:sqlite é mais estrito que o better-sqlite3 em alguns pontos, então
// este adaptador normaliza os parâmetros antes de repassá-los:
//  - objetos com chaves extras (o better-sqlite3 as ignora; o node:sqlite falha
//    com "Unknown named parameter");
//  - arrays como lista de parâmetros posicionais (ex.: stmt.run([a, b]));
//  - booleanos, convertidos para 0/1.

function normalizeValue(value) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value) || Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function namedParameters(sql) {
  const names = new Set();
  // Ignora literais de texto para não confundir '@' ou ':' dentro de strings.
  const stripped = String(sql).replace(/'(?:[^']|'')*'/g, "''");
  for (const match of stripped.matchAll(/[@:$]([A-Za-z_][A-Za-z0-9_]*)/g)) names.add(match[1]);
  return names;
}

class Statement {
  constructor(statement, sql) {
    this._statement = statement;
    this._names = namedParameters(sql);
    this.source = sql;
  }

  _params(args) {
    const params = [];
    for (const arg of args) {
      if (Array.isArray(arg)) {
        params.push(...arg.map(normalizeValue));
      } else if (isPlainObject(arg)) {
        const filtered = {};
        for (const [key, value] of Object.entries(arg)) {
          if (this._names.has(key)) filtered[key] = normalizeValue(value);
        }
        params.push(filtered);
      } else {
        params.push(normalizeValue(arg));
      }
    }
    // O node:sqlite espera o objeto de parâmetros nomeados como primeiro argumento.
    const objectIndex = params.findIndex(isPlainObject);
    if (objectIndex > 0) params.unshift(params.splice(objectIndex, 1)[0]);
    return params;
  }

  run(...args) { return this._statement.run(...this._params(args)); }
  get(...args) { return this._statement.get(...this._params(args)); }
  all(...args) { return this._statement.all(...this._params(args)); }
  iterate(...args) { return this._statement.iterate(...this._params(args)); }
}

class Database {
  constructor(filename, options = {}) {
    this._db = new DatabaseSync(filename, {
      readOnly: Boolean(options.readonly),
      enableForeignKeyConstraints: false
    });
    this._transactionDepth = 0;
    this._savepointId = 0;
  }

  get inTransaction() {
    return this._transactionDepth > 0;
  }

  exec(sql) {
    this._db.exec(sql);
    return this;
  }

  prepare(sql) {
    return new Statement(this._db.prepare(sql), sql);
  }

  pragma(sql, options = {}) {
    const rows = this._db.prepare(`PRAGMA ${sql}`).all();
    if (options.simple) {
      const first = rows[0];
      return first ? Object.values(first)[0] : undefined;
    }
    return rows;
  }

  // Suporta transações aninhadas com SAVEPOINT, como o better-sqlite3.
  transaction(fn) {
    return (...args) => {
      const nested = this._transactionDepth > 0;
      const savepoint = `togi_sp_${++this._savepointId}`;
      this._db.exec(nested ? `SAVEPOINT ${savepoint}` : 'BEGIN');
      this._transactionDepth += 1;
      try {
        const result = fn(...args);
        this._transactionDepth -= 1;
        this._db.exec(nested ? `RELEASE ${savepoint}` : 'COMMIT');
        return result;
      } catch (error) {
        this._transactionDepth -= 1;
        try {
          if (nested) {
            this._db.exec(`ROLLBACK TO ${savepoint}`);
            this._db.exec(`RELEASE ${savepoint}`);
          } else {
            this._db.exec('ROLLBACK');
          }
        } catch {}
        throw error;
      }
    };
  }

  close() {
    return this._db.close();
  }
}

module.exports = Database;
