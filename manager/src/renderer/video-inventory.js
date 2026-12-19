// SPDX-License-Identifier: GPL-3.0-only
// Read-only Evo video inventory; only the two visible shell scripts run over SSH.
window.videoInventory = (() => {
  const api = window.installer;
  const byId = id => document.getElementById(id);
  const MAX_LOG = 4000000;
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
    byId('video-status').textContent = text;
  }

  function refresh() {
    byId('video-inventory').hidden = !available || target !== 'nbt-evo-id4';
    byId('video-start').disabled = !connected || globalBusy;
    byId('video-stop').disabled = !running || stopping;
    byId('video-save').disabled = !log;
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
    status('Connect to the Evo to collect the inventory.');
    refresh();
  }

  api.onVideoData(text => {
    log += text;
    if (log.length > MAX_LOG) log = '[Earlier output truncated]\n' + log.slice(-MAX_LOG);
    const output = byId('video-output');
    output.textContent = log;
    output.scrollTop = output.scrollHeight;
    byId('video-save').disabled = false;
  });

  api.onVideoExit(({ code }) => {
    running = false;
    stopping = false;
    releaseBusy();
    status(code === 0 ? 'Inventory complete. Review MISSING and NOT_COLLECTED entries before sharing.' :
      code === null ? 'Collection canceled.' : 'Collector exited with status ' + code + '.');
    refresh();
  });

  byId('video-start').addEventListener('click', async () => {
    if (globalBusy || !connected) return;
    ownsBusy = true;
    setBusy(true);
    log = '';
    byId('video-output').textContent = '';
    status('Collecting read-only HMI, Cinemo, Screen and LayerManager information…');
    refresh();
    try {
      await api.startVideo();
      running = true;
      status('Collecting over SSH. No playback, surface changes or io-nme writes are performed.');
    } catch (error) {
      releaseBusy();
      status(error.message);
    }
    refresh();
  });

  byId('video-stop').addEventListener('click', async () => {
    if (!running || stopping) return;
    stopping = true;
    status('Canceling the collector shell…');
    refresh();
    try {
      await api.stopVideo();
    } catch (error) {
      stopping = false;
      releaseBusy();
      status(error.message);
      refresh();
    }
  });

  byId('video-save').addEventListener('click', async () => {
    try {
      if (await api.saveVideoLog(log)) status('Inventory saved locally. Redact identifiers and credentials before sharing.');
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
