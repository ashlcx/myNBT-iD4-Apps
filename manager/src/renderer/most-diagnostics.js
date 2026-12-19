// SPDX-License-Identifier: GPL-3.0-only
// Evo-only SSH capture; the main process owns the probe and its firmware gate.
window.mostDiagnostics = (() => {
  const api = window.installer;
  const byId = id => document.getElementById(id);
  const MAX_LOG = 200000;
  let available = false;
  let target;
  let connected = false;
  let globalBusy = false;
  let running = false;
  let stopping = false;
  let ownsBusy = false;
  let setBusy = () => {};
  let log = '';

  function status(text) {
    byId('most-status').textContent = text;
  }

  function refresh() {
    byId('most-diagnostics').hidden = !available || target !== 'nbt-evo-id4';
    byId('most-start').disabled = !connected || globalBusy;
    byId('most-stop').disabled = !running || stopping;
    byId('most-raw').disabled = globalBusy;
    byId('most-save').disabled = !log;
  }

  function releaseBusy() {
    if (!ownsBusy) return;
    ownsBusy = false;
    setBusy(false);
  }

  function render(view) {
    target = view.target?.id;
    connected = view.connected;
    globalBusy = view.busy;
    refresh();
  }

  function reset() {
    running = false;
    stopping = false;
    releaseBusy();
    status('Connect to the Evo to start.');
    refresh();
  }

  api.onMostData(text => {
    log = (log + text).slice(-MAX_LOG);
    const output = byId('most-output');
    output.textContent = log;
    output.scrollTop = output.scrollHeight;
    byId('most-save').disabled = false;
  });

  api.onMostExit(({ code, error }) => {
    running = false;
    stopping = false;
    releaseBusy();
    status(error ? 'Capture failed: ' + error : code === 0 || code === null ? 'Capture stopped.' :
      'Probe exited with status ' + code + '.');
    refresh();
  });

  byId('most-start').addEventListener('click', async () => {
    if (globalBusy || !connected) return;
    ownsBusy = true;
    setBusy(true);
    status('Checking the DSI library and installing the probe…');
    try {
      await api.startMost({ raw: byId('most-raw').checked });
      running = true;
      status('Capturing over SSH. Stop the capture before disconnecting.');
    } catch (error) {
      releaseBusy();
      status(error.message);
    }
    refresh();
  });

  byId('most-stop').addEventListener('click', async () => {
    if (!running || stopping) return;
    stopping = true;
    status('Stopping the probe…');
    refresh();
    try {
      await api.stopMost();
    } catch (error) {
      stopping = false;
      releaseBusy();
      status(error.message);
      refresh();
    }
  });

  byId('most-save').addEventListener('click', async () => {
    try {
      if (await api.saveMostLog(log)) status('Log saved.');
    } catch (error) {
      status(error.message);
    }
  });

  return {
    render,
    reset,
    initialize(value, busyCallback) {
      available = value;
      setBusy = busyCallback;
      refresh();
    },
  };
})();
