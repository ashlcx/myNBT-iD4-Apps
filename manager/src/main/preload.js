// SPDX-License-Identifier: GPL-3.0-only
const { contextBridge, ipcRenderer } = require('electron');

async function invoke(channel, args) {
  const result = await ipcRenderer.invoke('installer:' + channel, args);
  if (result.error) throw new Error(result.error);
  return result.value;
}

function listen(channel, callback) {
  ipcRenderer.on('installer:' + channel, (_event, data) => callback(data));
}

contextBridge.exposeInMainWorld('installer', {
  initialize: () => invoke('initialize'),
  connect: options => invoke('connect', options),
  disconnect: () => invoke('disconnect'),
  restart: () => invoke('restart'),
  startMost: options => invoke('most-start', options),
  stopMost: () => invoke('most-stop'),
  saveMostLog: text => invoke('most-save', text),
  startVideo: () => invoke('video-start'),
  stopVideo: () => invoke('video-stop'),
  saveVideoLog: text => invoke('video-save', text),
  adapters: () => invoke('adapters'),
  openLink: url => invoke('open-link', url),
  search: options => invoke('search', options),
  cancelSearch: () => invoke('search-cancel'),
  onSearchProgress: callback => listen('search-progress', callback),
  consent: checks => invoke('consent', checks),
  operate: options => invoke('operate', options),
  releases: options => invoke('releases', options),
  download: options => invoke('download', options),
  checkUpdate: () => invoke('update-check'),
  downloadUpdate: () => invoke('update-download'),
  restartForUpdate: () => invoke('update-restart'),
  onUpdateProgress: callback => listen('update-progress', callback),
  onLog: callback => listen('log', callback),
  onProgress: callback => listen('progress', callback),
  onDisconnect: callback => listen('disconnected', callback),
  onMostData: callback => listen('most-data', callback),
  onMostExit: callback => listen('most-exit', callback),
  onVideoData: callback => listen('video-data', callback),
  onVideoExit: callback => listen('video-exit', callback),
});
