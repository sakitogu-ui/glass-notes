const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getTodos: () => ipcRenderer.invoke('todos:get'),
  saveTodos: (list) => ipcRenderer.invoke('todos:save', list),
  getTodo: (id) => ipcRenderer.invoke('todo:get', id),
  popupAction: (id, action) => ipcRenderer.send('popup:action', { id, action }),
  minimize: () => ipcRenderer.send('win:minimize'),
  close: () => ipcRenderer.send('win:close'),
  toggleTop: (on) => ipcRenderer.send('win:toggle-top', on),
  reveal: () => ipcRenderer.send('win:reveal'),
  hoverOut: () => ipcRenderer.send('win:hover-out'),
  onChanged: (cb) => ipcRenderer.on('todos:changed', () => cb())
});
