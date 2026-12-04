import crypto from 'node:crypto';

const SESSION_COOKIE = 'admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

const runtimeSecret =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const failedAttempts = new Map();

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createAdminSession(db, user, req) {
  const jti = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  const exp = now + SESSION_TTL_MS;
  const ip = req.ip || req.socket?.remoteAddress || '';
  const ua = String(req.get?.('user-agent') || '').slice(0, 240);

  db.prepare(
    `INSERT INTO admin_sessions (jti, user_id, ip_address, user_agent, expires_at, revoked)
     VALUES (?, ?, ?, ?, ?, 0)`
  ).run(jti, user.id, ip, ua, exp);

  db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(
    user.id
  );

  const payload = {
    jti,
    uid: user.id,
    role: user.role,
    email: user.email,
    iat: now,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', runtimeSecret)
    .update(encoded)
    .digest('base64url');

  return { token: `${encoded}.${sig}`, jti, exp };
}

export function verifySessionToken(db, token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', runtimeSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.jti || !payload.uid || !payload.exp || Date.now() > payload.exp) {
      return null;
    }

    const row = db
      .prepare(
        `SELECT s.jti, s.revoked, s.expires_at, u.id, u.email, u.name, u.role, u.is_active
         FROM admin_sessions s
         JOIN admin_users u ON u.id = s.user_id
         WHERE s.jti = ?`
      )
      .get(payload.jti);

    if (!row || row.revoked || !row.is_active || Date.now() > row.expires_at) {
      return null;
    }

    return {
      jti: row.jti,
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
  } catch {
    return null;
  }
}

export function revokeSession(db, jti) {
  if (!jti) return;
  db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE jti = ?').run(jti);
}

export function revokeOtherSessions(db, userId, currentJti) {
  const result = db
    .prepare(
      'UPDATE admin_sessions SET revoked = 1 WHERE user_id = ? AND jti != ? AND revoked = 0'
    )
    .run(userId, currentJti);
  return result.changes;
}

export function getRateLimitState(key) {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry) return { blocked: false, remainingAttempts: MAX_LOGIN_ATTEMPTS };
  if (entry.lockUntil && now < entry.lockUntil) {
    return {
      blocked: true,
      retryAfterSeconds: Math.ceil((entry.lockUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }
  if (entry.lockUntil && now >= entry.lockUntil) {
    failedAttempts.delete(key);
    return { blocked: false, remainingAttempts: MAX_LOGIN_ATTEMPTS };
  }
  return {
    blocked: false,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - entry.count),
  };
}

export function recordFailedAttempt(key) {
  const now = Date.now();
  const current = failedAttempts.get(key) || { count: 0, lockUntil: 0 };
  const nextCount = current.count + 1;
  const lockUntil = nextCount >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_MS : 0;
  failedAttempts.set(key, { count: nextCount, lockUntil });
  return {
    blocked: lockUntil > 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - nextCount),
    retryAfterSeconds: lockUntil ? Math.ceil(LOCKOUT_MS / 1000) : 0,
  };
}

export function clearFailedAttempts(key) {
  failedAttempts.delete(key);
}

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure:
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_INSECURE_COOKIE !== 'true',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function requireAdmin(db, allowedRoles = ['owner', 'manager', 'staff']) {
  return (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE];
    const actor = verifySessionToken(db, token);
    if (!actor) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    if (!allowedRoles.includes(actor.role)) {
      return res.status(403).json({
        error: `Insufficient permissions. Requires one of: ${allowedRoles.join(', ')}`,
      });
    }
    req.adminUser = actor;
    next();
  };
}

export function getAuthenticatedAdmin(db, req) {
  const token = req.cookies?.[SESSION_COOKIE];
  return verifySessionToken(db, token);
}
