// SPDX-License-Identifier: GPL-3.0-only
const { BrowserWindow, dialog, ipcMain, net, shell } = require('electron');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { DEFAULT_HOST, connect } = require('#nbt/ssh');
const { discover, isLinkLocal, listAdapters } = require('#nbt/discover');
const { InstallError } = require('#nbt/errors');
const { DISCLAIMER_CHECKS, consentStore } = require('./consent');
const { discoverApps } = require('./apps');
const { checkPageUpdate } = require('#nbt/page-update');
const { exclusive, removal } = require('#nbt/operations');
const { restartHeadUnit } = require('#nbt/restart');
const { releaseStore } = require('./releases');
const { RELEASES_PAGE } = require('./updater');
const { TARGETS, headUnitTarget, supports } = require('#nbt/targets');
const { createMostDiagnostics } = require('#nbt/most-diagnostics');
const { createVideoInventory } = require('#nbt/video-inventory');

function registerHandlers({ root, payload, userData, apps = discoverApps(root), connectHeadUnit = connect,
  findHeadUnit = discover, adapters = listAdapters, restart = restartHeadUnit, lock = exclusive, manage = removal,
  downloads = releaseStore({ folder: join(userData, 'packages'), fetch: (url, options) => net.fetch(url, options) }),
  updates = null, quit = () => {}, diagnostics = createMostDiagnostics(payload),
  videoInventory = createVideoInventory() }) {
  const consent = consentStore(userData);
  let transport;
  let transportFrom;
  let sessionTarget;
  let probeProcess;
  let videoProcess;
  let busy = false;
  let handingOver = false;
  let search;

  function handle(channel, action, exclusive = false) {
    ipcMain.handle(channel, async (event, args) => {
      if (event.senderFrame !== event.sender.mainFrame) return { error: 'Invalid installer request.' };
      if (exclusive && busy) return { error: 'Another operation is in progress.' };
      if (exclusive) busy = true;
      const send = (name, data) => {
        if (!event.sender.isDestroyed()) event.sender.send(name, data);
      };
      const log = line => send('installer:log', line);
      try {
        return { value: await action(args, { log, send, event }) };
      } catch (error) {
        log('Error: ' + error.message);
        return { error: error.message };
      } finally {
        if (exclusive) busy = false;
      }
    });
  }


  handle('installer:initialize', async () => ({
    consent: await consent.read(),
    version: require(join(root, 'package.json')).version,
    host: DEFAULT_HOST,
    targets: TARGETS,
    mostDiagnostics: diagnostics.available(),
    videoInventory: videoInventory.available(),
    apps: [...apps.values()].map(({ id, name, description, image, engine, controlUnit, settingsFields, fileCount,
      payloadFolder, releases, authors, project, updated, targets }) => ({
      releases, id, name, description, image, engine, controlUnit, settingsFields, payloadFolder, targets,
      authors, project, updated,
      fileCount: typeof fileCount === 'function' ? fileCount(join(payload, payloadFolder ?? id)) : fileCount,
    })),
  }));

  // an adapter chosen in the window must still be one of the PC's adapters; none means automatic
  function adapterAddress(localAddress) {
    if (localAddress === undefined || localAddress === null || localAddress === '') return undefined;
    if (!adapters().some(({ address }) => address === localAddress)) {
      throw new InstallError('That network adapter is no longer there. Choose it again.');
    }
    return localAddress;
  }

  handle('installer:adapters', async () => adapters());

  // only the Manager's releases, an app's project page and its authors' GitHub profiles open, in the PC's browser
  handle('installer:open-link', async url => {
    const known = url === RELEASES_PAGE || [...apps.values()].some(app => app.project === url ||
      app.authors?.some(author => 'https://github.com/' + author.github === url));
    if (!known) throw new InstallError('Unknown link.');
    await shell.openExternal(url);
  });

  // the first call of a new version also tells the old one that this window works; null without an updater
  handle('installer:update-check', async (_args, { log }) => {
    if (!updates) return null;
    const replaced = await updates.finish();
    const offer = await updates.check().catch(error => {
      log('No check for a new Apps Manager: ' + error.message + '.');
      return null;
    });
    return { replaced, offer };
  });

  handle('installer:update-download', async (_args, { send }) => {
    await updates.download(part => send('installer:update-progress', part));
  });

  // exclusive: it is refused while the head unit is being changed, and nothing starts on the head unit meanwhile
  handle('installer:update-restart', async (_args, { log }) => {
    handingOver = true;
    try {
      log('Starting the new version ...');
      await updates.restart();
    } finally {
      handingOver = false;
    }
    quit();
  }, true);

  handle('installer:search', async ({ localAddress } = {}, { log, send }) => {
    const from = adapterAddress(localAddress);
    search = new AbortController();
    try {
      return await findHeadUnit({ signal: search.signal, log, localAddress: from,
        onProgress: progress => send('installer:search-progress', progress) });
    } finally {
      search = null;
    }
  }, true);

  handle('installer:search-cancel', async () => search?.abort());

  function released(id) {
    const app = apps.get(id);
    if (!app?.releases) throw new InstallError('Unknown installer operation.');
    return app;
  }

  handle('installer:releases', async ({ id, refresh }, { log }) => {
    const app = released(id);
    if (refresh !== true) return downloads.list(app);
    log(`Checking github.com/${app.releases.repository} for new versions ...`);
    const found = await downloads.list(app, true);
    log(found.problem ? 'The check failed: ' + found.problem + '.' :
      `${found.releases.length} versions found, the newest is ${found.releases[0].version}.`);
    return found;
  });

  handle('installer:download', async ({ id, version }, { log, send }) => {
    const app = released(id);
    await downloads.load(app, version, log, part => send('installer:progress', { step: 'download', part }));
    return downloads.list(app);
  }, true);

  // a page comes with this build; a phone package comes from its project's releases
  async function bundle(app, version, log, send) {
    if (!app.releases) return app.loadPayload(join(payload, app.payloadFolder ?? app.id), true);
    send('installer:progress', { step: 'download', part: 0 });
    return downloads.load(app, version, log, part => send('installer:progress', { step: 'download', part }));
  }

  // a package with two slots also shows what each holds; the state itself stays valid when that cannot be read
  async function withSlots(app, nbt, state, log) {
    if (!app.readSlots || !state || state.restartRequired) return state;
    try {
      return { ...state, slots: await app.readSlots(nbt, state.running) };
    } catch (error) {
      log('The slots could not be read: ' + error.message);
      return state;
    }
  }

  function stopProbe() {
    const process = probeProcess;
    probeProcess = null;
    process?.stop();
    return process;
  }

  function watchProbe(process, send, log) {
    process.done.then(({ code }) => {
      if (probeProcess === process) probeProcess = null;
      send('installer:most-exit', { code });
    }, error => {
      if (probeProcess === process) probeProcess = null;
      log('Error: ' + error.message);
      send('installer:most-exit', { code: -1 });
    });
  }

  function stopVideo() {
    const process = videoProcess;
    videoProcess = null;
    process?.stop();
    return process;
  }

  function watchVideo(process, send, log) {
    process.done.then(({ code }) => {
      if (videoProcess === process) videoProcess = null;
      send('installer:video-exit', { code });
    }, error => {
      if (videoProcess === process) videoProcess = null;
      log('Error: ' + error.message);
      send('installer:video-exit', { code: -1 });
    });
  }

  handle('installer:disconnect', async (_args, { log }) => {
    const session = transport;
    stopProbe();
    stopVideo();
    transport = null;
    sessionTarget = null;
    session?.close();
    if (session) log('Disconnected from the head unit.');
  }, true);

  handle('installer:restart', async (_args, { log }) => {
    const session = transport;
    if (!session) throw new InstallError('Connect to the head unit first.');
    if (sessionTarget !== 'nbt') throw new InstallError('Restart is not available for this head unit target.');
    await lock(session, async () => {
      const forgiven = [];
      const attempt = async (app, run) => {
        try {
          return await run();
        } catch (error) {
          log(app.name + ': ' + error.message);
        }
      };
      for (const app of apps.values()) {
        if (!supports(app, sessionTarget)) continue;
        const undo = await attempt(app, () => app.remote(session).forgiveStart?.());
        if (undo) forgiven.push([app, undo]);
      }
      try {
        if (transport !== session) throw new InstallError('Restart not confirmed. Connection lost.');
        await restart(session, transportFrom, log);
      } catch (error) {
        for (const [app, undo] of forgiven) await attempt(app, undo);
        throw error;
      }
    }, log);
    // the head unit goes down now; close the session so its loss is not reported as an error
    if (transport === session) transport = null;
    sessionTarget = null;
    session.close();
  }, true);

  handle('installer:consent', async ({ checks }) => {
    if (checks !== DISCLAIMER_CHECKS) throw new InstallError('Tick all the boxes first.');
    await consent.accept();
  });

  handle('installer:connect', async ({ host, port, user, password, localAddress, target = 'nbt' }, { log, send }) => {
    const selectedTarget = headUnitTarget(target);
    const compatible = new Map([...apps].filter(([, app]) => supports(app, selectedTarget.id)));
    const canDiagnose = selectedTarget.id === 'nbt-evo-id4' &&
      (diagnostics.available() || videoInventory.available());
    if (!compatible.size && !canDiagnose) throw new InstallError('This build has no apps for ' + selectedTarget.short + '.');
    if (typeof host !== 'string' || !host.trim() || !Number.isInteger(port) || port < 1 || port > 65535 ||
        typeof user !== 'string' || !user.trim() || typeof password !== 'string') {
      throw new InstallError('Fill in the address, the port (1 to 65535) and the user.');
    }
    // automatic: a head unit on the ENET link is reached from the PC's only 169.254 adapter, if there is just one
    let from = adapterAddress(localAddress);
    const linked = adapters().filter(adapter => adapter.linkLocal);
    if (from === undefined && isLinkLocal(host.trim()) && linked.length === 1) from = linked[0].address;
    stopProbe();
    stopVideo();
    transport?.close();
    transport = null;
    sessionTarget = null;
    const session = await connectHeadUnit({ host: host.trim(), port, user: user.trim(), password, localAddress: from }, log, () => {
      if (session !== transport) return;
      probeProcess = null;
      videoProcess = null;
      transport = null;
      sessionTarget = null;
      send('installer:disconnected');
    });
    transport = session;
    transportFrom = from;
    sessionTarget = selectedTarget.id;
    const states = [];
    const packages = new Map();
    for (const [id, app] of compatible) {
      const key = app.payloadFolder ?? id;
      if (packages.has(key)) {
        states.push([id, packages.get(key)]);
        continue;
      }
      let state;
      try {
        const remote = app.remote(session);
        state = await withSlots(app, remote, await manage(app, remote, log).status(), log);
      } catch (error) {
        if (transport !== session) throw new InstallError('SSH error: Connection lost.');
        log('Error: ' + error.message);
        state = { error: error.message };
      }
      packages.set(key, state);
      states.push([id, state]);
    }
    if (transport !== session) throw new InstallError('SSH error: Connection lost.');
    return Object.fromEntries(states);
  }, true);

  handle('installer:most-start', async ({ raw = false } = {}, { log, send }) => {
    if (!transport || sessionTarget !== 'nbt-evo-id4') throw new InstallError('Connect to an NBT Evo first.');
    if (probeProcess) throw new InstallError('MOST diagnostics are already running.');
    if (videoProcess) throw new InstallError('Stop the video inventory first.');
    const session = transport;
    const process = await diagnostics.start(session, {
      raw, log, onData: chunk => send('installer:most-data', chunk.toString()),
    });
    if (transport !== session) {
      process.stop();
      throw new InstallError('SSH error: Connection lost.');
    }
    probeProcess = process;
    watchProbe(process, send, log);
  }, true);

  handle('installer:most-stop', async () => {
    const process = stopProbe();
    if (process) await process.done;
  }, true);

  handle('installer:most-save', async (text, { event }) => {
    if (typeof text !== 'string' || !text || text.length > 200000) throw new InstallError('Invalid diagnostic log.');
    const selection = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save MOST diagnostic log', defaultPath: 'most-diagnostics.log',
      filters: [{ name: 'Log files', extensions: ['log', 'txt'] }],
    });
    if (selection.canceled) return false;
    await writeFile(selection.filePath, text, 'utf8');
    return true;
  });

  handle('installer:video-start', async (_args, { log, send }) => {
    if (!transport || sessionTarget !== 'nbt-evo-id4') throw new InstallError('Connect to an NBT Evo first.');
    if (videoProcess) throw new InstallError('The video inventory is already running.');
    if (probeProcess) throw new InstallError('Stop MOST diagnostics first.');
    const session = transport;
    const process = await videoInventory.start(session, chunk => send('installer:video-data', chunk.toString()));
    if (transport !== session) {
      process.stop();
      throw new InstallError('SSH error: Connection lost.');
    }
    videoProcess = process;
    watchVideo(process, send, log);
  }, true);

  handle('installer:video-stop', async () => {
    const process = stopVideo();
    if (process) await process.done;
  }, true);

  handle('installer:video-save', async (text, { event }) => {
    if (typeof text !== 'string' || !text || text.length > 4000000) throw new InstallError('Invalid video inventory.');
    const selection = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Save Android Auto video inventory', defaultPath: 'nbt-evo-video-inventory.log',
      filters: [{ name: 'Log files', extensions: ['log', 'txt'] }],
    });
    if (selection.canceled) return false;
    await writeFile(selection.filePath, text, 'utf8');
    return true;
  });

  handle('installer:operate', async ({ id, operation, settings, version, slot }, { log, send, event }) => {
    const app = apps.get(id);
    if (!app || !transport) throw new InstallError('Connect to the head unit first.');
    if (!supports(app, sessionTarget)) throw new InstallError('This app is not available for the connected head unit.');
    const nbt = app.remote(transport);
    const manager = manage(app, nbt, log);
    if (['install', 'uninstall', 'select-slot', 'remove-slot'].includes(operation)) {
      if (!await consent.read()) throw new InstallError('Accept the disclaimer first.');
    }
    switch (operation) {
      case 'install': {
        const { providers, files } = await bundle(app, version, log, send);
        send('installer:progress', { step: 'connect' });
        const state = await manager.write(operation, () => app.install(nbt, providers, files, log, (step, copied) =>
          send('installer:progress', { step, copied, total: files.length }),
        app.payloadFolder === 'phone' ? { slot } : settings));
        return withSlots(app, nbt, state, log);
      }
      case 'uninstall': {
        send('installer:progress', { step: 'connect' });
        send('installer:progress', { step: 'remove' });
        return manager.write(operation);
      }
      case 'select-slot':
      case 'remove-slot': {
        const change = operation === 'select-slot' ? app.selectSlot : app.removeSlot;
        if (!change) throw new InstallError('Unknown installer operation.');
        return withSlots(app, nbt, await manager.write(operation, () => change(nbt, slot, log)), log);
      }
      case 'status':
        return withSlots(app, nbt, await manager.status(), log);
      case 'check-update': {
        const pack = await bundle(app, version, log, send);
        const result = app.checkUpdate ? await app.checkUpdate(nbt, pack, log) : await checkPageUpdate(nbt, pack.files);
        log(app.name + (result.current ? ' is up to date.' : ': a different version is available.'));
        return result;
      }
      case 'logs': {
        const selection = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
          title: 'Save logs',
          properties: ['openDirectory', 'createDirectory'],
        });
        if (selection.canceled) return { canceled: true };
        return app.saveLogs(nbt, selection.filePaths[0], log);
      }
      default:
        throw new InstallError('Unknown installer operation.');
    }
  }, true);

  // closing during the hand-over is harmless: the old file stays until the new version takes its place
  return { isBusy: () => (busy || Boolean(probeProcess) || Boolean(videoProcess)) && !handingOver };
}

module.exports = { registerHandlers };
