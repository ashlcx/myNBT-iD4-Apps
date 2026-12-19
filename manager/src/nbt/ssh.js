// SPDX-License-Identifier: GPL-3.0-only
const { createHash } = require('node:crypto');
const { Client, utils } = require('ssh2');
const { InstallError } = require('./errors');
const { execute, start } = require('./ssh-exec');

const DEFAULT_HOST = '169.254.199.99';

function connect({ host = DEFAULT_HOST, port = 22, user = 'root', password, localAddress }, log, onDisconnect) {
  return new Promise((resolve, reject) => {
    const client = new Client();
    let fingerprint;
    let ready = false;
    client.on('error', error => {
      if (ready) return;
      if (error.level === 'client-authentication') {
        reject(new InstallError('Login failed: wrong user or password.'));
      } else if (error.level === 'client-socket' || error.level === 'client-timeout' || error.code) {
        reject(new InstallError('No connection to ' + host + ':' + port + ' (' + error.message +
          '). Cable, IP address and ignition?'));
      } else {
        reject(new InstallError('SSH error: ' + error.message));
      }
    });
    client.once('close', () => {
      if (ready) onDisconnect?.();
      else reject(new InstallError('SSH error: Connection lost before login.'));
    });
    client.once('ready', () => {
      ready = true;
      log('SSH ' + user + '@' + host + ':' + port + (localAddress ? ' from ' + localAddress : '') + '  host key ' + fingerprint);
      // the PC's address on the link this session uses, so a reset through the gateway stays on it
      const linkAddress = client._sock?.localAddress?.replace(/^::ffff:/, '');
      resolve({ execute: (command, options) => execute(client, command, options),
        start: (command, onData, stdin) => start(client, command, onData, stdin), close: () => client.end(), linkAddress });
    });
    client.connect({
      host, port, username: user, password, ...(localAddress ? { localAddress } : {}),
      authHandler: ['password'], readyTimeout: 20000, keepaliveInterval: 15000,
      algorithms: {
        serverHostKey: { append: ['ssh-rsa'] },
        kex: { append: ['diffie-hellman-group14-sha1', 'diffie-hellman-group1-sha1', 'diffie-hellman-group-exchange-sha1'] },
        cipher: { append: ['aes128-cbc', 'aes256-cbc', '3des-cbc'] },
        hmac: { append: ['hmac-sha1'] },
      },
      hostVerifier(key) {
        const type = utils.parseKey(key).type;
        fingerprint = type + ' ' + createHash('sha256').update(key).digest('hex').slice(0, 32);
        return true;
      },
    });
  });
}

module.exports = { connect, DEFAULT_HOST };
