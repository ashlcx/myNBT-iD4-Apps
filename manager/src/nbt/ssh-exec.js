// SPDX-License-Identifier: GPL-3.0-only
const { InstallError } = require('./errors');

function execute(client, command, { stdin, timeout, check, maxOutput = Infinity }) {
  return new Promise((resolve, reject) => {
    let channel;
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      client.off('close', disconnected);
      if (error) {
        reject(error);
        channel?.close();
      } else resolve(result);
    };
    // started says whether the head unit had opened the command's channel before the link dropped
    const disconnected = () => finish(Object.assign(new InstallError('SSH error: Connection lost.'), { started: Boolean(channel) }));
    let timer = setTimeout(() => finish(new InstallError('Timeout: ' + command)), 20000);
    client.once('close', disconnected);
    client.exec(command, (error, stream) => {
      if (settled) {
        stream?.close();
        return;
      }
      if (error) {
        finish(new InstallError('SSH error: ' + error.message));
        return;
      }
      channel = stream;
      clearTimeout(timer);
      timer = setTimeout(() => finish(new InstallError('Timeout: ' + command)), timeout * 1000);

      const out = [];
      const err = [];
      let size = 0;
      let code = -1;
      stream.on('data', chunk => {
        size += chunk.length;
        if (size <= maxOutput) out.push(chunk);
      });
      stream.stderr.on('data', chunk => err.push(chunk));
      stream.once('error', error => finish(new InstallError('SSH error: ' + error.message)));
      stream.once('exit', status => { if (typeof status === 'number') code = status; });
      stream.once('close', status => {
        if (typeof status === 'number') code = status;
        const stdout = size <= maxOutput ? Buffer.concat(out) : Buffer.alloc(0);
        const stderr = Buffer.concat(err);
        if (check && code !== 0) {
          finish(new InstallError('Command failed (' + code + '): ' + command + '\n' + (stderr.length ? stderr : stdout)));
        } else finish(null, { code, stdout, stderr });
      });
      stream.end(stdin);
    });
  });
}

module.exports = { execute, start };

function start(client, command, onData = () => {}, stdin) {
  return new Promise((resolve, reject) => {
    client.exec(command, (error, stream) => {
      if (error) {
        reject(new InstallError('SSH error: ' + error.message));
        return;
      }
      let code = null;
      let fallback;
      let closed = false;
      const done = new Promise((resolveDone, rejectDone) => {
        stream.on('data', onData);
        stream.stderr.on('data', onData);
        stream.once('error', error => rejectDone(new InstallError('SSH error: ' + error.message)));
        stream.once('exit', status => { if (typeof status === 'number') code = status; });
        stream.once('close', status => {
          closed = true;
          if (typeof status === 'number') code = status;
          clearTimeout(fallback);
          resolveDone({ code });
        });
      });
      resolve({
        done,
        stop() {
          if (fallback || closed) return;
          fallback = setTimeout(() => stream.close(), 2000);
          fallback.unref();
          stream.signal('TERM');
        },
      });
      stream.end(stdin);
    });
  });
}
