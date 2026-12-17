'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const on = (ch) => (fn) => { ipcRenderer.on(ch, (_e, v) => fn(v)); };
contextBridge.exposeInMainWorld('nota', {
  ask: (name, ...args) => ipcRenderer.invoke('nota:ask', name, args),
  onState: on('nota:state'),
  onQueue: on('nota:queue'),
  onColor: on('nota:color'),
  onSettings: on('nota:settings'),
  onFlash: on('nota:flash'),
  onSearch: on('nota:search'),
  onSpectrum: on('nota:spectrum'),
});
