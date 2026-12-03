// 가짜 Claude 데스크톱 앱의 페이지 쪽. 설치한 Claude 앱이 페이지에 주는 claude.use('desktop')을 흉내 내어, 부름을 main.cjs로 넘긴다.
const { ipcRenderer } = require('electron');
const call = (name, arg) => ipcRenderer.invoke('desk', name, arg).then((r) => { if (r && r.__error) throw new Error(r.__error); return r; });
const desktop = Object.freeze({
  install: { state: async () => 'installed' },
  permissions: { state: async (n) => (n ? (n === 'overlay' ? 'granted' : 'unavailable') : { overlay: 'granted' }), request: async () => ({ overlay: 'granted' }), manage: async () => {} },
  window: {
    getOptions: () => call('getOptions'), setOptions: (o) => call('setOptions', o),
    getBounds: () => call('getBounds'), setBounds: (b) => call('setBounds', b), place: (p) => call('place', p),
    show: () => call('show'), hide: () => call('hide'),
  },
  app: { dock: { setIcon: async () => ({ written: true }), setBadge: async () => true } },
});
window.claude = { use: async (name) => (name === 'desktop' ? desktop : null) };
