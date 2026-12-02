'use strict';
const crypto = require('node:crypto');
const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
module.exports = function (getOwner) {
  return function gatewayAuth(req, res, next) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    const node = getOwner();
    if (!node) {
      res.statusCode = 503;
      return res.end(
        'Gateway-Node in Node-RED konfigurieren und deployen. Benutzername und Passwort im Node hinterlegen.',
      );
    }
    let valid = false;
    try {
      const header = req.headers.authorization || '',
        [user, ...parts] = Buffer.from(header.replace(/^Basic /, ''), 'base64')
          .toString()
          .split(':');
      valid =
        header.startsWith('Basic ') &&
        crypto.timingSafeEqual(digest(user), digest(node.credentials.username)) &&
        crypto.timingSafeEqual(digest(parts.join(':')), digest(node.credentials.password));
    } catch {}
    if (!valid) {
      res.setHeader('WWW-Authenticate', 'Basic realm="Node-RED Protocol Gateway"');
      res.statusCode = 401;
      return res.end('Anmeldung mit den im Gateway-Node hinterlegten Zugangsdaten erforderlich');
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (req.headers['x-gateway-request'] !== '1') {
        res.statusCode = 403;
        return res.end('Anfragekennung fehlt');
      }
      try {
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
          res.statusCode = 403;
          return res.end('Fremder Ursprung');
        }
      } catch {
        res.statusCode = 403;
        return res.end('Ungültiger Ursprung');
      }
    }
    next();
  };
};
