const express = require('express');
const fs      = require('fs');
const path    = require('path');
const crypto  = require('crypto');

const app        = express();
const PORT       = process.env.PORT || 3000;
const DATA_DIR   = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PUBLIC     = path.join(__dirname, 'public');

// ── OWNER EMAIL ───────────────────────────────────────────────────────────────
// Anyone signing up with this email automatically gets admin role
const OWNER_EMAIL = 'privateuseonly1011@gmail.com';

app.use(express.json({ limit: '20mb' }));
app.use(express.static(PUBLIC));

// ── Data helpers ──────────────────────────────────────────────────────────────
function ensureDir() { fs.mkdirSync(DATA_DIR, { recursive: true }); }
function loadJSON(file, def) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); } catch(e) {}
  return def;
}
function saveJSON(file, data) {
  ensureDir();
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

let DB    = loadJSON(STORE_FILE, {});
let users = loadJSON(USERS_FILE, []);
const sessions = {};  // token → userId (in-memory; cleared on restart)

// ── Auth helpers ──────────────────────────────────────────────────────────────
const SALT = process.env.AUTH_SALT || 'fleet_command_2026_secret';
function hashPwd(pwd) { return crypto.createHash('sha256').update(pwd + SALT).digest('hex'); }
function genToken()   { return crypto.randomBytes(32).toString('hex'); }
function saveUsers()  { saveJSON(USERS_FILE, users); }

function authMW(req, res, next) {
  const token = req.headers['x-auth-token'];
  if (!token || !sessions[token]) return res.status(401).json({ error: 'Not authenticated' });
  const user = users.find(u => u.id === sessions[token]);
  if (!user) return res.status(401).json({ error: 'User not found' });
  req.user = user;
  next();
}
function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}

// ── Seed default admin (first run only) ──────────────────────────────────────
if (users.length === 0) {
  users.push({
    id: 'admin_1',
    name: 'Admin',
    email: OWNER_EMAIL,
    password: hashPwd('admin123'),
    role: 'admin',
    createdAt: new Date().toISOString(),
    phone: '',
    approved: true
  });
  saveUsers();
  console.log('✓ Default admin created:', OWNER_EMAIL, '/ admin123');
}

// ── SSE clients (real-time push) ──────────────────────────────────────────────
const sseClients = new Set();

function broadcast(key, value) {
  const msg = `data: ${JSON.stringify({ key, value })}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch(e) { sseClients.delete(res); }
  }
}

app.get('/api/events', (req, res) => {
  res.set({
    'Content-Type':  'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection':    'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders();
  res.write(': connected\n\n');

  const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch(e) {} }, 25000);
  sseClients.add(res);

  req.on('close', () => { clearInterval(hb); sseClients.delete(res); });
});

// ── Auth endpoints ────────────────────────────────────────────────────────────
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'Name, email and password are required' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const norm = email.toLowerCase().trim();
  if (users.find(u => u.email === norm))
    return res.status(409).json({ error: 'That email is already registered' });

  // Special owner email → admin; everyone else → customer
  const role = norm === OWNER_EMAIL.toLowerCase() ? 'admin' : 'customer';

  const user = {
    id: 'u_' + Date.now(),
    name: name.trim(),
    email: norm,
    password: hashPwd(password),
    role,
    createdAt: new Date().toISOString(),
    phone: '',
    approved: true
  };
  users.push(user);
  saveUsers();

  const token = genToken();
  sessions[token] = user.id;
  const { password: _, ...safe } = user;
  res.json({ token, user: safe });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required' });

  const user = users.find(u => u.email === email.toLowerCase().trim());
  if (!user || user.password !== hashPwd(password))
    return res.status(401).json({ error: 'Invalid email or password' });

  const token = genToken();
  sessions[token] = user.id;
  const { password: _, ...safe } = user;
  res.json({ token, user: safe });
});

app.get('/api/auth/me', authMW, (req, res) => {
  const { password: _, ...safe } = req.user;
  res.json(safe);
});

app.post('/api/auth/logout', authMW, (req, res) => {
  delete sessions[req.headers['x-auth-token']];
  res.json({ ok: true });
});

// ── User management (admin only) ──────────────────────────────────────────────
app.get('/api/users', authMW, adminOnly, (req, res) => {
  res.json(users.map(({ password: _, ...u }) => u));
});

app.put('/api/users/:id', authMW, adminOnly, (req, res) => {
  const idx = users.findIndex(u => u.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: 'User not found' });
  // Cannot demote yourself
  if (req.params.id === req.user.id && req.body.role && req.body.role !== 'admin')
    return res.status(400).json({ error: 'Cannot change your own role' });
  const allowed = ['role', 'name', 'phone', 'approved'];
  allowed.forEach(k => { if (req.body[k] !== undefined) users[idx][k] = req.body[k]; });
  saveUsers();
  const { password: _, ...safe } = users[idx];
  // Broadcast user change so portals can react
  broadcast('fc_users_updated', safe);
  res.json(safe);
});

app.delete('/api/users/:id', authMW, adminOnly, (req, res) => {
  if (req.params.id === req.user.id)
    return res.status(400).json({ error: 'Cannot delete your own account' });
  users = users.filter(u => u.id !== req.params.id);
  saveUsers();
  res.json({ ok: true });
});

// ── Portal data store ─────────────────────────────────────────────────────────
app.get('/api/data', (req, res) => res.json(DB));

app.get('/api/data/:key', (req, res) => {
  const v = DB[req.params.key];
  v !== undefined ? res.json({ key: req.params.key, value: v })
                  : res.status(404).json({ error: 'Not found' });
});

app.put('/api/data/:key', (req, res) => {
  if (req.body.value === undefined)
    return res.status(400).json({ error: 'Missing value' });
  DB[req.params.key] = req.body.value;
  saveJSON(STORE_FILE, DB);
  broadcast(req.params.key, req.body.value);   // push to all SSE clients
  res.json({ ok: true });
});

app.delete('/api/data/:key', (req, res) => {
  delete DB[req.params.key];
  saveJSON(STORE_FILE, DB);
  res.json({ ok: true });
});

app.delete('/api/data', (req, res) => {
  DB = {};
  saveJSON(STORE_FILE, DB);
  broadcast('fc_reset', null);
  res.json({ ok: true, message: 'All data cleared' });
});

// ── Fallback → login page ─────────────────────────────────────────────────────
app.get('/', (req, res) => res.redirect('/login.html'));
app.get('*', (req, res) => {
  const file = path.join(PUBLIC, req.path);
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return res.sendFile(file);
  res.sendFile(path.join(PUBLIC, 'login.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚗  Fleet Command  →  http://localhost:${PORT}`);
  console.log(`    Owner login:  ${OWNER_EMAIL} / admin123`);
  console.log(`    All new signups default to: customer\n`);
});
