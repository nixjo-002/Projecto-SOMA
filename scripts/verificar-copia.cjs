// Se ejecuta con el mismo perfil privado y las mismas dependencias que la API del Redmi.
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const base = process.env.HOME + '/.local/state/soma/produccion-local';
const local = createRequire(base + '/build/backend/package.json');
const { Client } = local('pg');

async function verify() {
  const { DB_HOST, DB_PORT, DB_USER, DB_NAME, SOMA_FUND_OWNER_USER_ID } = process.env;
  const owner = readFileSync(base + '/fund-owner', 'utf8').trim();
  if (DB_HOST !== base + '/socket' || DB_PORT !== '5434' || DB_USER !== 'soma' ||
      DB_NAME !== 'soma_local' || !owner || SOMA_FUND_OWNER_USER_ID !== owner) {
    throw Error('Perfil incorrecto');
  }
  const db = new Client({
    host: DB_HOST, port: 5434, user: DB_USER, database: DB_NAME, connectionTimeoutMillis: 3000,
  });
  await db.connect();
  try {
    await db.query('BEGIN READ ONLY');
    const { rows: [row] } = await db.query(`
      SELECT current_database() AS name, current_setting('port') AS port,
             current_setting('data_directory') AS dir, inet_server_addr() IS NULL AS socket,
             EXISTS (SELECT 1 FROM users WHERE id = $1 AND is_active) AS owner,
             EXISTS (SELECT 1 FROM personal_soma_custody WHERE user_id = $1) AS custody`, [owner]);
    if (row.name !== DB_NAME || row.port !== DB_PORT || row.dir !== base + '/data' ||
        !row.socket || !row.owner || !row.custody) throw Error('Identidad incorrecta');
    console.log('soma_local · socket 5434 · directorio, titular y custodia verificados');
    if (process.argv[2] === 'codigo') await showLinkCode(db);
  } finally {
    await db.end();
  }
}

async function showLinkCode(db) {
  const { linkCodeMatches } = local('./dist/auth/device-link.js');
  const { rows } = await db.query(`
    SELECT id, code_hash FROM auth_link_challenges
    WHERE consumed_at IS NULL AND expires_at > NOW() LIMIT 2`);
  if (rows.length !== 1) {
    console.log(rows.length ? 'Hay varias solicitudes activas.' : 'Sin solicitudes de vinculación activas.');
    return;
  }
  const { rows: messages } = await db.query(`
    SELECT substring(message FROM '[0-9]{6}') AS code FROM notification_deliveries
    WHERE created_at >= NOW() - INTERVAL '10 minutes' AND message ~ '[0-9]{6}'`);
  const match = messages.find(({ code }) => linkCodeMatches(rows[0].id, rows[0].code_hash, code));
  console.log(match ? match.code : 'Sin código de vinculación confirmado en la cola local.');
}

verify().catch(() => {
  console.error('No se pudo verificar la copia privada del Redmi. Revisa docs/copia-local.md.');
  process.exitCode = 1;
});
