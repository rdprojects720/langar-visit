import { col } from '../db.js';
import { HttpError, normBadge, ser, str } from '../util.js';
import { isExpired, sessionOf } from '../session.js';
import { hashPassword, loginGuard, signToken, verifyPassword } from '../auth.js';

const loginOf = (body) => str(body.login ?? body.badgeId);

export const routes = [
  ['POST', '/auth/login', async ({ body, ip }) => {
    const login = loginOf(body);
    const password = String(body.password ?? '');
    if (!login || !password) throw new HttpError(400, 'Enter Badge ID or Email, and password');
    const key = `${ip}|${login.toLowerCase()}`;
    loginGuard.check(key);
    const filter = login.includes('@') ? { emailKey: login.toLowerCase() } : { badgeKey: normBadge(login) };
    const user = ser(await col('users').findOne(filter));
    // same message and similar work whether the account exists or not
    if (!user || !(await verifyPassword(user, password))) {
      loginGuard.fail(key);
      throw new HttpError(401, 'Wrong Badge ID / Email or password');
    }
    loginGuard.ok(key);
    if (user.active === false) throw new HttpError(403, 'This account is disabled. Contact your Incharge.');
    if (isExpired(user)) throw new HttpError(403, 'This temporary login has expired');
    return { token: signToken(user), ...(await sessionOf(user)) };
  }, { public: true }],

  ['GET', '/auth/me', async ({ user }) => sessionOf(user)],

  ['POST', '/auth/theme', async ({ user, body }) => {
    const hex = /^#[0-9a-fA-F]{6}$/;
    const { c1, c2, name } = body || {};
    if (!hex.test(String(c1)) || !hex.test(String(c2))) throw new HttpError(400, 'Pick two valid colours');
    const theme = { c1: c1.toLowerCase(), c2: c2.toLowerCase(), name: str(name).slice(0, 24) || 'Custom' };
    await col('users').updateOne({ _id: user.id }, { $set: { theme } });
    return { ok: true, theme };
  }],

  ['POST', '/auth/change-password', async ({ user, body, ip }) => {
    const { oldPassword, newPassword } = body;
    if (!newPassword || String(newPassword).length < 6) throw new HttpError(400, 'New password must be at least 6 characters');
    if (newPassword === user.badgeId) throw new HttpError(400, 'Choose a password different from your Badge ID');
    // Right after login the user is forced to choose a password: they just proved the old one, so it is not asked again
    if (!user.mustChangePassword) {
      const key = `${ip}|pw|${user.id}`;
      loginGuard.check(key);
      if (!(await verifyPassword(user, oldPassword))) {
        loginGuard.fail(key);
        throw new HttpError(400, 'Current password is wrong');
      }
      loginGuard.ok(key);
    }
    const passwordHash = await hashPassword(newPassword);
    const tokenVersion = (user.tokenVersion || 0) + 1; // signs out every other device
    await col('users').updateOne({ _id: user.id }, { $set: { passwordHash, mustChangePassword: false, tokenVersion } });
    return { ok: true, token: signToken({ id: user.id, tokenVersion }) };
  }],
];
