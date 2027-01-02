import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import config from '../config.js';

const databasePath = process.env.DATABASE_PATH || './data/togi.sqlite';
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  jid TEXT PRIMARY KEY,
  name TEXT,
  tokens INTEGER NOT NULL DEFAULT ${config.economy.startingBalance},
  last_daily INTEGER NOT NULL DEFAULT 0,
  last_weekly INTEGER NOT NULL DEFAULT 0,
  last_steal INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  afk_since INTEGER,
  afk_reason TEXT,
  job TEXT,
  pet_shop_level INTEGER NOT NULL DEFAULT 1,
  sticker_nick TEXT NOT NULL DEFAULT '',
  steal_count INTEGER NOT NULL DEFAULT 0,
  steal_window_start INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS groups (
  jid TEXT PRIMARY KEY,
  subject TEXT,
  antilink INTEGER NOT NULL DEFAULT 0,
  antiflood INTEGER NOT NULL DEFAULT 0,
  anti_profanity INTEGER NOT NULL DEFAULT 0,
  profanity_words TEXT NOT NULL DEFAULT '[]',
  warn_limit INTEGER NOT NULL DEFAULT 3,
  warn_timeout_ms INTEGER NOT NULL DEFAULT 0,
  soadm_only INTEGER NOT NULL DEFAULT 0,
  welcome_enabled INTEGER NOT NULL DEFAULT 1,
  welcome_message TEXT NOT NULL DEFAULT '',
  goodbye_enabled INTEGER NOT NULL DEFAULT 1,
  goodbye_message TEXT NOT NULL DEFAULT '',
  rules_text TEXT NOT NULL DEFAULT '',
  schedule_enabled INTEGER NOT NULL DEFAULT 0,
  close_time TEXT NOT NULL DEFAULT '22:00',
  open_time TEXT NOT NULL DEFAULT '07:00',
  schedule_last_action TEXT NOT NULL DEFAULT '',
  sds_enabled INTEGER NOT NULL DEFAULT 0,
  sds_words TEXT NOT NULL DEFAULT '[]',
  sds_action TEXT NOT NULL DEFAULT 'warn',
  sds_warn_after INTEGER NOT NULL DEFAULT 5,
  sds_mute_after INTEGER NOT NULL DEFAULT 3,
  sds_mute_seconds INTEGER NOT NULL DEFAULT 600,
  profanity_action TEXT NOT NULL DEFAULT 'warn',
  profanity_warn_after INTEGER NOT NULL DEFAULT 5,
  profanity_mute_after INTEGER NOT NULL DEFAULT 3,
  profanity_mute_seconds INTEGER NOT NULL DEFAULT 600
);
CREATE TABLE IF NOT EXISTS inventory (jid TEXT NOT NULL,item_id TEXT NOT NULL,quantity INTEGER NOT NULL DEFAULT 0,PRIMARY KEY (jid,item_id));
CREATE TABLE IF NOT EXISTS pets (id INTEGER PRIMARY KEY AUTOINCREMENT,owner_jid TEXT NOT NULL,name TEXT NOT NULL,species TEXT NOT NULL,health INTEGER NOT NULL DEFAULT 100,hunger INTEGER NOT NULL DEFAULT 100,thirst INTEGER NOT NULL DEFAULT 100,happiness INTEGER NOT NULL DEFAULT 100,last_needs_update INTEGER NOT NULL DEFAULT 0,walk_count INTEGER NOT NULL DEFAULT 0,walk_date TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'vivo',created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS quiz_stats (jid TEXT PRIMARY KEY,correct INTEGER NOT NULL DEFAULT 0,wrong INTEGER NOT NULL DEFAULT 0,streak INTEGER NOT NULL DEFAULT 0,best_streak INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS rp_relationships (user_a TEXT PRIMARY KEY,user_b TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rp_family (user_jid TEXT NOT NULL,relation TEXT NOT NULL,target_jid TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY (user_jid,relation,target_jid));
CREATE TABLE IF NOT EXISTS group_houses (group_jid TEXT PRIMARY KEY,name TEXT NOT NULL,level INTEGER NOT NULL DEFAULT 1,points INTEGER NOT NULL DEFAULT 0,created_by TEXT,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS house_contributions (group_jid TEXT NOT NULL,user_jid TEXT NOT NULL,points INTEGER NOT NULL DEFAULT 0,PRIMARY KEY (group_jid,user_jid));
CREATE TABLE IF NOT EXISTS user_cards (jid TEXT NOT NULL,card_id TEXT NOT NULL,quantity INTEGER NOT NULL DEFAULT 0,PRIMARY KEY (jid,card_id));
CREATE TABLE IF NOT EXISTS game_stats (jid TEXT PRIMARY KEY,played INTEGER NOT NULL DEFAULT 0,wins INTEGER NOT NULL DEFAULT 0,best_score INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS togi_logs (id INTEGER PRIMARY KEY AUTOINCREMENT,actor_jid TEXT NOT NULL,actor_name TEXT NOT NULL,target_jid TEXT NOT NULL,target_name TEXT NOT NULL,group_jid TEXT,group_name TEXT NOT NULL,action TEXT NOT NULL,amount INTEGER NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS group_mutes (group_jid TEXT NOT NULL,user_jid TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(group_jid,user_jid));
CREATE TABLE IF NOT EXISTS security_strikes (group_jid TEXT NOT NULL,user_jid TEXT NOT NULL,kind TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,PRIMARY KEY(group_jid,user_jid,kind));
`);

const migrations = [
  'ALTER TABLE users ADD COLUMN job TEXT',
  'ALTER TABLE users ADD COLUMN pet_shop_level INTEGER NOT NULL DEFAULT 1',
  "ALTER TABLE users ADD COLUMN sticker_nick TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE users ADD COLUMN steal_count INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN steal_window_start INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN anti_profanity INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE groups ADD COLUMN profanity_words TEXT NOT NULL DEFAULT '[]'",
  'ALTER TABLE groups ADD COLUMN warn_limit INTEGER NOT NULL DEFAULT 3',
  'ALTER TABLE groups ADD COLUMN warn_timeout_ms INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN soadm_only INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN welcome_enabled INTEGER NOT NULL DEFAULT 1',
  "ALTER TABLE groups ADD COLUMN welcome_message TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE groups ADD COLUMN goodbye_enabled INTEGER NOT NULL DEFAULT 1',
  "ALTER TABLE groups ADD COLUMN goodbye_message TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN rules_text TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE groups ADD COLUMN schedule_enabled INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE groups ADD COLUMN close_time TEXT NOT NULL DEFAULT '22:00'",
  "ALTER TABLE groups ADD COLUMN open_time TEXT NOT NULL DEFAULT '07:00'",
  "ALTER TABLE groups ADD COLUMN schedule_last_action TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE group_mutes ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN sds_enabled INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE groups ADD COLUMN sds_words TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE groups ADD COLUMN sds_action TEXT NOT NULL DEFAULT 'warn'",
  'ALTER TABLE groups ADD COLUMN sds_warn_after INTEGER NOT NULL DEFAULT 5',
  'ALTER TABLE groups ADD COLUMN sds_mute_after INTEGER NOT NULL DEFAULT 3',
  'ALTER TABLE groups ADD COLUMN sds_mute_seconds INTEGER NOT NULL DEFAULT 600',
  "ALTER TABLE groups ADD COLUMN profanity_action TEXT NOT NULL DEFAULT 'warn'",
  'ALTER TABLE groups ADD COLUMN profanity_warn_after INTEGER NOT NULL DEFAULT 5',
  'ALTER TABLE groups ADD COLUMN profanity_mute_after INTEGER NOT NULL DEFAULT 3',
  'ALTER TABLE groups ADD COLUMN profanity_mute_seconds INTEGER NOT NULL DEFAULT 600',
  'ALTER TABLE groups ADD COLUMN sds_ai_rules INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN sds_ai_fights INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE groups ADD COLUMN sds_ai_notify TEXT NOT NULL DEFAULT 'grupo'",
  'ALTER TABLE groups ADD COLUMN sds_ai_delete INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE groups ADD COLUMN sds_ai_demote INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE groups ADD COLUMN sds_ai_lock_minutes INTEGER NOT NULL DEFAULT 10',
  'ALTER TABLE groups ADD COLUMN togi_alive INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE groups ADD COLUMN togi_alive_nicks TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN togi_alive_mode TEXT NOT NULL DEFAULT 'normal'",
  'ALTER TABLE groups ADD COLUMN profanity_admins INTEGER NOT NULL DEFAULT 0',
  'CREATE TABLE IF NOT EXISTS alive_messages (id INTEGER PRIMARY KEY AUTOINCREMENT,chat TEXT NOT NULL,who TEXT NOT NULL,name TEXT NOT NULL,target TEXT NOT NULL DEFAULT \'\',text TEXT NOT NULL,at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS alive_messages_chat ON alive_messages(chat,id)',
  "ALTER TABLE alive_messages ADD COLUMN mid TEXT NOT NULL DEFAULT ''",
  "CREATE UNIQUE INDEX IF NOT EXISTS alive_messages_mid ON alive_messages(chat,mid) WHERE mid<>''",
  'CREATE TABLE IF NOT EXISTS alive_stickers (id INTEGER PRIMARY KEY AUTOINCREMENT,chat TEXT NOT NULL,hash TEXT NOT NULL,description TEXT NOT NULL,ok INTEGER NOT NULL DEFAULT 0,seen_at INTEGER NOT NULL,last_sent INTEGER NOT NULL DEFAULT 0,UNIQUE(chat,hash))',
  'CREATE TABLE IF NOT EXISTS security_strikes (group_jid TEXT NOT NULL,user_jid TEXT NOT NULL,kind TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,PRIMARY KEY(group_jid,user_jid,kind))',
  'ALTER TABLE pets ADD COLUMN thirst INTEGER NOT NULL DEFAULT 100',
  'ALTER TABLE pets ADD COLUMN last_needs_update INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE pets ADD COLUMN walk_count INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE pets ADD COLUMN walk_date TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE pets ADD COLUMN status TEXT NOT NULL DEFAULT 'vivo'"
];

for (const sql of migrations) {
  try {
    db.exec(sql);
  } catch (error) {
    if (!String(error?.message || '').includes('duplicate column name')) throw error;
  }
}

export function ensureUser(jid, name = 'Usuário') { db.prepare('INSERT INTO users (jid,name) VALUES (?,?) ON CONFLICT(jid) DO UPDATE SET name=excluded.name').run(jid,name); return getUser(jid); }
export function getUser(jid) { return db.prepare('SELECT * FROM users WHERE jid=?').get(jid); }
export function getTopUsers(limit=10) { return db.prepare('SELECT jid,name,tokens,xp,level FROM users ORDER BY tokens DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10))); }
export function getTopXP(limit=10) { return db.prepare('SELECT jid,name,tokens,xp,level FROM users ORDER BY xp DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10))); }
export function getTopActivity(limit=10) { return db.prepare('SELECT u.jid,u.name,g.played,g.wins,g.best_score FROM game_stats g JOIN users u ON u.jid=g.jid ORDER BY g.played DESC,g.wins DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10))); }
export function getTopWins(limit=10) { return db.prepare('SELECT u.jid,u.name,g.played,g.wins,g.best_score FROM game_stats g JOIN users u ON u.jid=g.jid ORDER BY g.wins DESC,g.played DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10))); }
export function getTopStreak(limit=10) { return db.prepare('SELECT u.jid,u.name,q.correct,q.wrong,q.streak,q.best_streak FROM quiz_stats q JOIN users u ON u.jid=q.jid ORDER BY q.best_streak DESC,q.correct DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10))); }

function memberFilter(memberJids) { return [...new Set((memberJids || []).map(String).filter(Boolean))]; }
export function getUserRanks(jid, memberJids = null) {
  const user = getUser(jid); if (!user) return null;
  const games = getGameStats(jid); const quiz = getQuizStats(jid);
  const members = memberFilter(memberJids);
  const scoped = members.length ? members : null;
  const inClause = scoped ? ` AND jid IN (${scoped.map(() => '?').join(',')})` : '';
  const params = scoped ? (value) => [value, ...scoped] : (value) => [value];
  const tokenRank = db.prepare(`SELECT COUNT(*)+1 AS rank FROM users WHERE tokens > ?${inClause}`).get(...params(Number(user.tokens||0))).rank;
  const xpRank = db.prepare(`SELECT COUNT(*)+1 AS rank FROM users WHERE xp > ?${inClause}`).get(...params(Number(user.xp||0))).rank;
  const activity = Number(games?.played||0), wins = Number(games?.wins||0), bestStreak = Number(quiz?.best_streak||0);
  const statsClause = scoped ? ` AND jid IN (${scoped.map(() => '?').join(',')})` : '';
  const statsParams = scoped ? (value) => [value, ...scoped] : (value) => [value];
  const activityRank = db.prepare(`SELECT COUNT(*)+1 AS rank FROM game_stats WHERE played > ?${statsClause}`).get(...statsParams(activity)).rank;
  const winsRank = db.prepare(`SELECT COUNT(*)+1 AS rank FROM game_stats WHERE wins > ?${statsClause}`).get(...statsParams(wins)).rank;
  const streakRank = db.prepare(`SELECT COUNT(*)+1 AS rank FROM quiz_stats WHERE best_streak > ?${statsClause}`).get(...statsParams(bestStreak)).rank;
  return { tokenRank,xpRank,activityRank,winsRank,streakRank };
}
export function getGroupTopUsers(memberJids, limit=10) { const members=memberFilter(memberJids); if(!members.length)return []; const q=members.map(()=>'?').join(','); return db.prepare(`SELECT jid,name,tokens,xp,level FROM users WHERE jid IN (${q}) ORDER BY tokens DESC LIMIT ?`).all(...members,Math.max(1,Math.min(50,Number(limit)||10))); }
export function getGroupTopActivity(memberJids, limit=10) { const members=memberFilter(memberJids); if(!members.length)return []; const q=members.map(()=>'?').join(','); return db.prepare(`SELECT u.jid,u.name,g.played,g.wins,g.best_score FROM game_stats g JOIN users u ON u.jid=g.jid WHERE g.jid IN (${q}) ORDER BY g.played DESC,g.wins DESC LIMIT ?`).all(...members,Math.max(1,Math.min(50,Number(limit)||10))); }
export function getGroupTopWins(memberJids, limit=10) { const members=memberFilter(memberJids); if(!members.length)return []; const q=members.map(()=>'?').join(','); return db.prepare(`SELECT u.jid,u.name,g.played,g.wins,g.best_score FROM game_stats g JOIN users u ON u.jid=g.jid WHERE g.jid IN (${q}) ORDER BY g.wins DESC,g.played DESC LIMIT ?`).all(...members,Math.max(1,Math.min(50,Number(limit)||10))); }
export function getGroupQuizRank(memberJids, limit=10) { const members=memberFilter(memberJids); if(!members.length)return []; const q=members.map(()=>'?').join(','); return db.prepare(`SELECT u.jid,u.name,q.correct,q.wrong,q.best_streak,(q.correct*10-q.wrong) AS score FROM quiz_stats q JOIN users u ON u.jid=q.jid WHERE q.jid IN (${q}) ORDER BY score DESC,q.correct DESC LIMIT ?`).all(...members,Math.max(1,Math.min(50,Number(limit)||10))); }
export function getGroupTopStreak(memberJids, limit=10) { const members=memberFilter(memberJids); if(!members.length)return []; const q=members.map(()=>'?').join(','); return db.prepare(`SELECT u.jid,u.name,q.correct,q.wrong,q.streak,q.best_streak FROM quiz_stats q JOIN users u ON u.jid=q.jid WHERE q.jid IN (${q}) ORDER BY q.best_streak DESC,q.correct DESC LIMIT ?`).all(...members,Math.max(1,Math.min(50,Number(limit)||10))); }

export function updateUser(jid,patch){const allowed=new Set(['name','tokens','last_daily','last_weekly','last_steal','steal_count','steal_window_start','xp','level','afk_since','afk_reason','job','pet_shop_level','sticker_nick']);const keys=Object.keys(patch).filter(k=>allowed.has(k));if(!keys.length)return getUser(jid);const set=keys.map(k=>`${k}=@${k}`).join(', ');db.prepare(`UPDATE users SET ${set} WHERE jid=@jid`).run({...patch,jid});return getUser(jid);}
export function getStealStatus(jid) {
  const user = getUser(jid);
  if (!user) return { count: 0, windowStart: 0, remaining: 3 };
  const now = Date.now();
  const windowStart = Number(user.steal_window_start || 0);
  if (!windowStart || now - windowStart >= 60 * 60 * 1000) return { count: 0, windowStart: now, remaining: 3 };
  const count = Number(user.steal_count || 0);
  return { count, windowStart, remaining: Math.max(0, 3 - count) };
}
export function consumeStealAttempt(jid) {
  const now = Date.now();
  const user = getUser(jid);
  if (!user) return { allowed: false, remaining: 0, resetAt: now + 60 * 60 * 1000 };
  let count = Number(user.steal_count || 0);
  let windowStart = Number(user.steal_window_start || 0);
  if (!windowStart || now - windowStart >= 60 * 60 * 1000) { count = 0; windowStart = now; }
  if (count >= 3) return { allowed: false, remaining: 0, resetAt: windowStart + 60 * 60 * 1000 };
  count += 1;
  updateUser(jid, { steal_count: count, steal_window_start: windowStart });
  return { allowed: true, remaining: 3 - count, resetAt: windowStart + 60 * 60 * 1000 };
}
export function addTogiLog({ actorJid, actorName, targetJid, targetName, groupJid = null, groupName = 'Conversa privada', action, amount }) {
  db.prepare('INSERT INTO togi_logs (actor_jid,actor_name,target_jid,target_name,group_jid,group_name,action,amount,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(actorJid,actorName,targetJid,targetName,groupJid,groupName,action,Math.trunc(amount),Date.now());
}
export function getTogiLogs(limit = 30) {
  return db.prepare('SELECT * FROM togi_logs ORDER BY id DESC LIMIT ?').all(Math.max(1, Math.min(100, Number(limit) || 30)));
}
export function getPurchaseLogs(limit = 10) {
  return db.prepare("SELECT * FROM togi_logs WHERE action LIKE 'compra:%' ORDER BY id DESC LIMIT ?").all(Math.max(1, Math.min(50, Number(limit) || 10)));
}
export function resetUserAccount(jid, mode = 'tokens') {
  const id = String(jid || '').trim();
  if (!id) return null;
  const user = getUser(id);
  if (!user) return null;
  if (mode === 'tokens') { updateUser(id, { tokens: 0 }); return getUser(id); }
  if (mode !== 'tudo') throw new Error('Modo de reset inválido.');
  const tx = db.transaction(() => {
    updateUser(id, { tokens: config.economy.startingBalance,last_daily:0,last_weekly:0,last_steal:0,xp:0,level:1,afk_since:null,afk_reason:null,job:null,pet_shop_level:1,sticker_nick:'',steal_count:0,steal_window_start:0 });
    db.prepare('DELETE FROM inventory WHERE jid=?').run(id);
    db.prepare('DELETE FROM user_cards WHERE jid=?').run(id);
    db.prepare('DELETE FROM quiz_stats WHERE jid=?').run(id);
    db.prepare('DELETE FROM game_stats WHERE jid=?').run(id);
    db.prepare('DELETE FROM pets WHERE owner_jid=?').run(id);
    db.prepare('DELETE FROM rp_relationships WHERE user_a=? OR user_b=?').run(id,id);
    db.prepare('DELETE FROM rp_family WHERE user_jid=? OR target_jid=?').run(id,id);
  });
  tx();
  return getUser(id);
}
export function addTokens(jid,amount){db.prepare('UPDATE users SET tokens=MAX(0,tokens+?) WHERE jid=?').run(Math.trunc(amount),jid);return getUser(jid);}
export function spendTokens(jid,amount){const cost=Math.max(0,Math.trunc(amount));const result=db.prepare('UPDATE users SET tokens=tokens-? WHERE jid=? AND tokens>=?').run(cost,jid,cost);return result.changes>0;}
// ===== Togi Vivo: memória da conversa e figurinhas =====
export const ALIVE_KEEP = 400;
const ALIVE_MAX_AGE = 3 * 24 * 60 * 60 * 1000;
// Devolve 0 se a mensagem já estava guardada.
export function saveAliveMessage(chat, m) {
  const saved = db.prepare('INSERT OR IGNORE INTO alive_messages(chat,who,name,target,text,at,mid) VALUES(?,?,?,?,?,?,?)').run(chat, m.who, m.name, m.target || '', m.text, m.at, m.mid || '');
  if (!Number(saved.changes)) return 0;
  const id = Number(saved.lastInsertRowid);
  if (id % 50 === 0) {
    db.prepare('DELETE FROM alive_messages WHERE at<?').run(Date.now() - ALIVE_MAX_AGE);
    db.prepare('DELETE FROM alive_messages WHERE chat=? AND id NOT IN (SELECT id FROM alive_messages WHERE chat=? ORDER BY at DESC,id DESC LIMIT ?)').run(chat, chat, ALIVE_KEEP);
  }
  return id;
}
export function updateAliveMessage(m) { db.prepare('UPDATE alive_messages SET text=?,target=? WHERE id=?').run(m.text, m.target || '', m.id); }
export function loadAliveMessages(chat) { return db.prepare('SELECT id,who,name,target,text,at,mid FROM alive_messages WHERE chat=? AND at>? ORDER BY at DESC,id DESC LIMIT ?').all(chat, Date.now() - ALIVE_MAX_AGE, ALIVE_KEEP).reverse(); }
export function clearAliveMessages(chat) { db.prepare('DELETE FROM alive_messages WHERE chat=?').run(chat); }
export function findAliveSticker(hash) { return db.prepare('SELECT description,ok FROM alive_stickers WHERE hash=? LIMIT 1').get(hash); }
const unusedHashes = hashes => hashes.filter(hash => !db.prepare('SELECT 1 FROM alive_stickers WHERE hash=? LIMIT 1').get(hash));
// Guarda no máximo 80 por grupo; devolve os arquivos que não são mais usados.
export function saveAliveSticker(chat, s) {
  db.prepare('INSERT INTO alive_stickers(chat,hash,description,ok,seen_at) VALUES(?,?,?,?,?) ON CONFLICT(chat,hash) DO UPDATE SET seen_at=excluded.seen_at').run(chat, s.hash, s.description, s.ok ? 1 : 0, Date.now());
  const old = db.prepare('SELECT hash FROM alive_stickers WHERE chat=? ORDER BY seen_at DESC,id DESC LIMIT -1 OFFSET 80').all(chat).map(row => row.hash);
  for (const hash of old) db.prepare('DELETE FROM alive_stickers WHERE chat=? AND hash=?').run(chat, hash);
  return unusedHashes(old);
}
export function listAliveStickers(chat) { return db.prepare('SELECT id,hash,description,last_sent FROM alive_stickers WHERE chat=? AND ok=1 ORDER BY seen_at DESC').all(chat); }
export function markAliveStickerSent(chat, hash) { db.prepare('UPDATE alive_stickers SET last_sent=? WHERE chat=? AND hash=?').run(Date.now(), chat, hash); }
export function clearAliveStickers(chat) {
  const hashes = db.prepare('SELECT hash FROM alive_stickers WHERE chat=?').all(chat).map(row => row.hash);
  db.prepare('DELETE FROM alive_stickers WHERE chat=?').run(chat);
  return unusedHashes(hashes);
}
export function listAliveGroups(){return db.prepare('SELECT jid FROM groups WHERE togi_alive=1').all().map(row=>row.jid);}
export function getGroup(jid){return db.prepare('SELECT * FROM groups WHERE jid=?').get(jid);}
export function getScheduledGroups(){return db.prepare('SELECT * FROM groups WHERE schedule_enabled=1').all();}
export function ensureGroup(jid,subject=''){const value=String(subject||'');db.prepare("INSERT INTO groups (jid,subject) VALUES (?,?) ON CONFLICT(jid) DO UPDATE SET subject=CASE WHEN excluded.subject<>'' THEN excluded.subject ELSE groups.subject END").run(jid,value);return getGroup(jid);}
export function updateGroup(jid,patch){const allowed=new Set(['subject','antilink','antiflood','anti_profanity','profanity_words','warn_limit','warn_timeout_ms','soadm_only','welcome_enabled','welcome_message','goodbye_enabled','goodbye_message','rules_text','schedule_enabled','close_time','open_time','schedule_last_action','sds_enabled','sds_words','sds_action','sds_warn_after','sds_mute_after','sds_mute_seconds','profanity_action','profanity_warn_after','profanity_mute_after','profanity_mute_seconds','sds_ai_rules','sds_ai_fights','sds_ai_notify','sds_ai_delete','sds_ai_demote','sds_ai_lock_minutes','togi_alive','togi_alive_nicks','togi_alive_mode','profanity_admins']);const keys=Object.keys(patch).filter(k=>allowed.has(k));if(!keys.length)return getGroup(jid);const set=keys.map(k=>`${k}=@${k}`).join(', ');db.prepare(`UPDATE groups SET ${set} WHERE jid=@jid`).run({...patch,jid});return getGroup(jid);}
export function getWarningConfig(groupJid){const group=ensureGroup(groupJid);return{limit:Math.max(1,Number(group.warn_limit||3)),timeoutMs:Math.max(0,Number(group.warn_timeout_ms||0))};}
export function setWarningConfig(groupJid,limit){const value=Math.max(1,Math.min(20,Math.trunc(Number(limit))));ensureGroup(groupJid);updateGroup(groupJid,{warn_limit:value});return getWarningConfig(groupJid);}
export function setWarningTimeout(groupJid,timeoutMs){const value=Math.max(0,Math.min(365*24*60*60*1000,Math.trunc(Number(timeoutMs))));ensureGroup(groupJid);updateGroup(groupJid,{warn_timeout_ms:value});return getWarningConfig(groupJid);}
export function isSoAdmEnabled(groupJid){return Boolean(Number(ensureGroup(groupJid).soadm_only||0));}
export function setSoAdm(groupJid,enabled){ensureGroup(groupJid);updateGroup(groupJid,{soadm_only:enabled?1:0});return isSoAdmEnabled(groupJid);}
export function clearAllSoAdm(){return db.prepare('UPDATE groups SET soadm_only=0 WHERE soadm_only<>0').run().changes;}
export function clearAllGroupMutes(){return db.prepare('DELETE FROM group_mutes').run().changes;}
export function setGroupMute(groupJid,userJid,expiresAt=0){const value=Math.max(0,Math.trunc(Number(expiresAt)||0));db.prepare('INSERT INTO group_mutes(group_jid,user_jid,created_at,expires_at) VALUES(?,?,?,?) ON CONFLICT(group_jid,user_jid) DO UPDATE SET created_at=excluded.created_at,expires_at=excluded.expires_at').run(groupJid,userJid,Date.now(),value);return true;}
export function getGroupMute(groupJid,userJid){const row=db.prepare('SELECT * FROM group_mutes WHERE group_jid=? AND user_jid=?').get(groupJid,userJid);if(!row)return null;if(Number(row.expires_at||0)>0&&Number(row.expires_at)<=Date.now()){db.prepare('DELETE FROM group_mutes WHERE group_jid=? AND user_jid=?').run(groupJid,userJid);return null;}return row;}
export function isGroupMuted(groupJid,userJid){return Boolean(getGroupMute(groupJid,userJid));}
export function removeGroupMute(groupJid,userJid){return db.prepare('DELETE FROM group_mutes WHERE group_jid=? AND user_jid=?').run(groupJid,userJid).changes>0;}
export function clearExpiredMutes(){return db.prepare('DELETE FROM group_mutes WHERE expires_at>0 AND expires_at<=?').run(Date.now()).changes;}
export function getSecurityStrike(groupJid,userJid,kind){return db.prepare('SELECT * FROM security_strikes WHERE group_jid=? AND user_jid=? AND kind=?').get(groupJid,userJid,kind)||{group_jid:groupJid,user_jid:userJid,kind,count:0,updated_at:0};}
export function incrementSecurityStrike(groupJid,userJid,kind){const now=Date.now();db.prepare('INSERT INTO security_strikes(group_jid,user_jid,kind,count,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(group_jid,user_jid,kind) DO UPDATE SET count=count+1,updated_at=excluded.updated_at').run(groupJid,userJid,kind,1,now);return getSecurityStrike(groupJid,userJid,kind);}
export function resetSecurityStrike(groupJid,userJid,kind){db.prepare('DELETE FROM security_strikes WHERE group_jid=? AND user_jid=? AND kind=?').run(groupJid,userJid,kind);}
export function getInventory(jid){return db.prepare('SELECT * FROM inventory WHERE jid=? AND quantity>0').all(jid);}
export function getItemQuantity(jid,itemId){return db.prepare('SELECT quantity FROM inventory WHERE jid=? AND item_id=?').get(jid,itemId)?.quantity||0;}
export function addItem(jid,itemId,quantity){db.prepare('INSERT INTO inventory (jid,item_id,quantity) VALUES (?,?,?) ON CONFLICT(jid,item_id) DO UPDATE SET quantity=quantity+excluded.quantity').run(jid,itemId,quantity);db.prepare('DELETE FROM inventory WHERE jid=? AND quantity<=0').run(jid);return getItemQuantity(jid,itemId);}
export function createPet(ownerJid,name,species){const now=Date.now();const result=db.prepare("INSERT INTO pets (owner_jid,name,species,health,hunger,thirst,happiness,last_needs_update,walk_count,walk_date,status,created_at) VALUES (?,?,?,100,100,100,100,?,0,?,'vivo',?)").run(ownerJid,name,species,now,'',now);return db.prepare('SELECT * FROM pets WHERE id=?').get(result.lastInsertRowid);}
export function getPets(ownerJid){return db.prepare('SELECT * FROM pets WHERE owner_jid=? ORDER BY id').all(ownerJid);}
export function getPet(ownerJid,petIdOrName){const numeric=/^\d+$/.test(String(petIdOrName));return numeric?db.prepare('SELECT * FROM pets WHERE owner_jid=? AND id=?').get(ownerJid,Number(petIdOrName)):db.prepare('SELECT * FROM pets WHERE owner_jid=? AND lower(name)=lower(?)').get(ownerJid,petIdOrName);}
export function getAllLivingPets(){return db.prepare("SELECT * FROM pets WHERE status='vivo'").all();}
export function getTopPets(limit=10){return db.prepare("SELECT owner_jid,name,species,health,hunger,thirst,happiness FROM pets WHERE status='vivo' ORDER BY happiness DESC,health DESC LIMIT ?").all(Math.max(1,Math.min(50,Number(limit)||10)));}
export function updatePet(id,patch){const allowed=['name','health','hunger','thirst','happiness','owner_jid','last_needs_update','walk_count','walk_date','status'];const keys=Object.keys(patch).filter(k=>allowed.includes(k));if(!keys.length)return db.prepare('SELECT * FROM pets WHERE id=?').get(id);const set=keys.map(k=>`${k}=@${k}`).join(', ');db.prepare(`UPDATE pets SET ${set} WHERE id=@id`).run({...patch,id});return db.prepare('SELECT * FROM pets WHERE id=?').get(id);}
export function transferPet(id,fromJid,toJid){const pet=db.prepare("SELECT * FROM pets WHERE id=? AND owner_jid=? AND status='vivo'").get(id,fromJid);if(!pet)return null;db.prepare('UPDATE pets SET owner_jid=? WHERE id=?').run(toJid,id);return db.prepare('SELECT * FROM pets WHERE id=?').get(id);}
function relationshipKey(a,b){return[String(a),String(b)].sort();}
export function getRelationship(jid){return db.prepare('SELECT * FROM rp_relationships WHERE user_a=? OR user_b=?').get(jid,jid)||null;}
export function setRelationship(a,b){const[userA,userB]=relationshipKey(a,b);db.prepare('INSERT OR REPLACE INTO rp_relationships(user_a,user_b,created_at) VALUES(?,?,?)').run(userA,userB,Date.now());return getRelationship(a);}
export function removeRelationship(jid){db.prepare('DELETE FROM rp_relationships WHERE user_a=? OR user_b=?').run(jid,jid);}
export function setFamilyRelation(userJid,relation,targetJid){const singleRelations=new Set(['pai','mae']);if(singleRelations.has(relation))db.prepare('DELETE FROM rp_family WHERE user_jid=? AND relation=?').run(userJid,relation);db.prepare('INSERT OR IGNORE INTO rp_family(user_jid,relation,target_jid,created_at) VALUES(?,?,?,?)').run(userJid,relation,targetJid,Date.now());return getFamily(userJid);}
export function getFamily(jid){return db.prepare('SELECT * FROM rp_family WHERE user_jid=? ORDER BY relation,created_at').all(jid);}
export function getQuizStats(jid){db.prepare('INSERT INTO quiz_stats(jid) VALUES(?) ON CONFLICT(jid) DO NOTHING').run(jid);return db.prepare('SELECT * FROM quiz_stats WHERE jid=?').get(jid);}
export function recordQuiz(jid,correct){const current=getQuizStats(jid);const streak=correct?current.streak+1:0;const best=Math.max(current.best_streak,streak);db.prepare('UPDATE quiz_stats SET correct=correct+?,wrong=wrong+?,streak=?,best_streak=? WHERE jid=?').run(correct?1:0,correct?0:1,streak,best,jid);return getQuizStats(jid);}
export function getQuizRank(limit=10){return db.prepare('SELECT u.jid,u.name,q.correct,q.wrong,q.best_streak,(q.correct*10-q.wrong) AS score FROM quiz_stats q JOIN users u ON u.jid=q.jid ORDER BY score DESC,q.correct DESC LIMIT ?').all(Math.max(1,Math.min(50,Number(limit)||10)));}
export function getHouse(groupJid){return db.prepare('SELECT * FROM group_houses WHERE group_jid=?').get(groupJid);}
export function createHouse(groupJid,name,createdBy){db.prepare('INSERT INTO group_houses(group_jid,name,created_by,created_at) VALUES(?,?,?,?)').run(groupJid,name,createdBy,Date.now());return getHouse(groupJid);}
export function renameHouse(groupJid,name){db.prepare('UPDATE group_houses SET name=? WHERE group_jid=?').run(name,groupJid);return getHouse(groupJid);}
export function contributeHouse(groupJid,userJid,points){const amount=Math.max(1,Math.trunc(points));db.prepare('INSERT INTO house_contributions(group_jid,user_jid,points) VALUES(?,?,?) ON CONFLICT(group_jid,user_jid) DO UPDATE SET points=points+excluded.points').run(groupJid,userJid,amount);db.prepare('UPDATE group_houses SET points=points+?,level=1+CAST((points+?)/1000 AS INTEGER) WHERE group_jid=?').run(amount,amount,groupJid);return getHouse(groupJid);}
export function getHouseContributions(groupJid,limit=10){return db.prepare('SELECT user_jid,points FROM house_contributions WHERE group_jid=? ORDER BY points DESC LIMIT ?').all(groupJid,Math.max(1,Math.min(20,Number(limit)||10)));}
export function getUserCards(jid){return db.prepare('SELECT card_id,quantity FROM user_cards WHERE jid=? AND quantity>0 ORDER BY card_id').all(jid);}
export function getCardQuantity(jid,cardId){return db.prepare('SELECT quantity FROM user_cards WHERE jid=? AND card_id=?').get(jid,cardId)?.quantity||0;}
export function addCard(jid,cardId,quantity=1){db.prepare('INSERT INTO user_cards(jid,card_id,quantity) VALUES(?,?,?) ON CONFLICT(jid,card_id) DO UPDATE SET quantity=quantity+excluded.quantity').run(jid,cardId,quantity);db.prepare('DELETE FROM user_cards WHERE jid=? AND quantity<=0').run(jid);return getCardQuantity(jid,cardId);}
export function removeCard(jid,cardId,quantity=1){return addCard(jid,cardId,-Math.abs(quantity));}
export function recordGame(jid,won,score=0){const current=getGameStats(jid);if(!current)db.prepare('INSERT INTO game_stats(jid,played,wins,best_score) VALUES(?,?,?,?)').run(jid,1,won?1:0,Math.max(0,Math.trunc(score)));else db.prepare('UPDATE game_stats SET played=played+1,wins=wins+?,best_score=MAX(best_score,?) WHERE jid=?').run(won?1:0,Math.max(0,Math.trunc(score)),jid);return getGameStats(jid);}
export function getGameStats(jid){return db.prepare('SELECT * FROM game_stats WHERE jid=?').get(jid);}
export function closeDatabase(){db.close();}
