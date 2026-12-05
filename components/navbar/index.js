Component({
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    title: { type: String, value: '' },
    brand: { type: Boolean, value: false },
    showBack: { type: Boolean, value: false },
    showSearchBar: { type: Boolean, value: false },
    searchPlaceholder: { type: String, value: '搜索短剧 / 演员' },
    transparent: { type: Boolean, value: false },
    theme: { type: String, value: 'light' }
  },

  data: {
    statusBarHeight: 44,
    menuTop: 48,
    menuHeight: 32,
    navTotalHeight: 88,
    menuRightPadding: 102
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const g = (app && app.globalData) || {};
      this.setData({
        statusBarHeight: g.statusBarHeight || 44,
        menuTop: g.menuTop || 48,
        menuHeight: g.menuHeight || 32,
        navTotalHeight: g.navTotalHeight || 88,
        menuRightPadding: g.menuRightPadding || 102
      });
    }
  },

  methods: {
    onBack() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 });
      } else {
        wx.switchTab({ url: '/pages/home/index' });
      }
    },
    onSearch() {
      wx.navigateTo({ url: '/pages/search/index' });
    }
  }
});
