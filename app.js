const api = require('./utils/api');

App({
  globalData: {
    statusBarHeight: 44,
    menuTop: 48,
    menuHeight: 32,
    navBarHeight: 44,
    navTotalHeight: 88,
    menuRightPadding: 100,
    windowWidth: 375,
    windowHeight: 812,
    safeBottom: 20,
    themeMode: 'light',
    theme: 'light',
    loggedIn: false,
    profile: null,
    syncSeq: { auth: 0, history: 0, fav: 0, resv: 0 },
    settings: {
      quality: '720p',
      speed: 1,
      autoNext: true,
      danmaku: true
    }
  },

  onLaunch() {
    this.initLayout();
    this.loadSettings();
    this.applyTheme(this.globalData.themeMode);
    this.refreshMe();
  },

  initLayout() {
    try {
      const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const menu = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      const statusBarHeight = win.statusBarHeight || 44;
      const windowWidth = win.windowWidth || 375;
      const windowHeight = win.windowHeight || 812;
      let menuTop = statusBarHeight + 6;
      let menuHeight = 32;
      let navBarHeight = 44;
      let menuRightPadding = 102;
      if (menu && menu.height) {
        menuTop = menu.top;
        menuHeight = menu.height;
        const gap = Math.max(4, menu.top - statusBarHeight);
        navBarHeight = gap * 2 + menu.height;
        menuRightPadding = (windowWidth - menu.left) + 10;
      }
      const safeBottom = win.safeArea
        ? Math.max(0, (win.screenHeight || windowHeight) - win.safeArea.bottom)
        : 0;
      this.globalData.statusBarHeight = statusBarHeight;
      this.globalData.menuTop = Math.round(menuTop);
      this.globalData.menuHeight = Math.round(menuHeight);
      this.globalData.navBarHeight = Math.max(44, Math.round(navBarHeight));
      this.globalData.navTotalHeight = statusBarHeight + this.globalData.navBarHeight;
      this.globalData.menuRightPadding = Math.round(menuRightPadding);
      this.globalData.windowWidth = windowWidth;
      this.globalData.windowHeight = windowHeight;
      this.globalData.safeBottom = Math.max(10, safeBottom);
    } catch (e) {
      console.warn('initLayout fallback', e);
    }
  },

  loadSettings() {
    try {
      const mode = wx.getStorageSync('lvguo.theme') || 'light';
      this.globalData.themeMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'light';
      const saved = wx.getStorageSync('lvguo.settings');
      if (saved && typeof saved === 'object') {
        this.globalData.settings = Object.assign({}, this.globalData.settings, saved);
      }
    } catch (_) {}
  },

  saveSettings(patch) {
    this.globalData.settings = Object.assign({}, this.globalData.settings, patch);
    try {
      wx.setStorageSync('lvguo.settings', this.globalData.settings);
    } catch (_) {}
  },

  applyTheme(mode) {
    const valid = ['light', 'dark', 'system'].includes(mode) ? mode : 'light';
    this.globalData.themeMode = valid;
    try {
      wx.setStorageSync('lvguo.theme', valid);
    } catch (_) {}
    let resolved = valid;
    if (valid === 'system') {
      try {
        const info = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync();
        resolved = info.theme === 'dark' ? 'dark' : 'light';
      } catch (_) {
        resolved = 'light';
      }
    }
    this.globalData.theme = resolved;
    if (typeof getCurrentPages === 'function' && getCurrentPages().length > 0) {
      wx.setNavigationBarColor({
        frontColor: resolved === 'dark' ? '#ffffff' : '#000000',
        backgroundColor: resolved === 'dark' ? '#000000' : '#ffffff',
        animation: { duration: 150, timingFunc: 'easeIn' },
        fail() {}
      });
    }
    return resolved;
  },

  markDirty(keys) {
    const seq = this.globalData.syncSeq;
    const arr = Array.isArray(keys) ? keys : [keys];
    arr.forEach(k => {
      if (k && typeof seq[k] === 'number') seq[k] += 1;
    });
  },

  async refreshMe() {
    try {
      const prevLogged = !!this.globalData.loggedIn;
      const data = await api.me();
      const nextLogged = !!(data && data.loggedIn);
      this.globalData.loggedIn = nextLogged;
      this.globalData.profile = (data && data.profile) || null;
      if (prevLogged !== nextLogged) {
        api.invalidateCache();
        this.markDirty(['auth', 'history', 'fav', 'resv']);
      }
      return data;
    } catch (_) {
      return { loggedIn: false };
    }
  }
});
