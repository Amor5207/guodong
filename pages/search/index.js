const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');

Page({
  data: {
    theme: 'light',
    menuTop: 48,
    menuHeight: 32,
    navTotalHeight: 88,
    menuRightPadding: 102,
    keyword: '',
    submitted: '',
    recent: [],
    suggests: [],
    hotItems: [],
    hotPage: 0,
    visibleHot: [],
    results: [],
    loading: false,
    hasMore: true,
    page: 1
  },

  onLoad() {
    const g = app.globalData;
    this.setData({
      theme: g.theme,
      menuTop: g.menuTop || 48,
      menuHeight: g.menuHeight || 32,
      navTotalHeight: g.navTotalHeight || 88,
      menuRightPadding: g.menuRightPadding || 102,
      recent: fmt.getRecentSearch()
    });
    this.loadHot();
  },

  onReachBottom() {
    if (this.data.submitted) {
      this.doSearch(false);
    }
  },

  async loadHot() {
    try {
      const res = await api.rank({ board: 'ranklist_hot_sc', offset: 0 });
      const items = ((res && res.items) || []).map(fmt.normalizeSeries);
      this.setData({
        hotItems: items,
        visibleHot: items.slice(0, 10)
      });
    } catch (_) {}
  },

  onSwapHot() {
    const { hotItems, hotPage } = this.data;
    if (hotItems.length <= 10) return;
    const pages = Math.ceil(hotItems.length / 10);
    const next = (hotPage + 1) % pages;
    this.setData({
      hotPage: next,
      visibleHot: hotItems.slice(next * 10, next * 10 + 10)
    });
  },

  onInput(e) {
    const v = e.detail.value;
    this.setData({ keyword: v });
    if (!v.trim()) {
      this.setData({ submitted: '', suggests: [], results: [] });
      return;
    }
    clearTimeout(this._sugTimer);
    this._sugTimer = setTimeout(async () => {
      try {
        const res = await api.suggest(v.trim());
        const words = (res && (res.words || res.items || [])) || [];
        if (this.data.keyword.trim() === v.trim() && !this.data.submitted) {
          this.setData({ suggests: words.slice(0, 8) });
        }
      } catch (_) {}
    }, 220);
  },

  onClearInput() {
    this.setData({ keyword: '', submitted: '', suggests: [], results: [] });
  },

  onConfirm() {
    this.runSearch(this.data.keyword);
  },

  onTapWord(e) {
    const w = e.currentTarget.dataset.word;
    if (!w) return;
    this.setData({ keyword: w });
    this.runSearch(w);
  },

  openDetailByItem(item) {
    if (!item || !item.id) return;
    const q = `id=${encodeURIComponent(item.id)}&title=${encodeURIComponent(item.title || '')}&cover=${encodeURIComponent(item.cover || '')}&count=${item.count || 0}&heat=${encodeURIComponent(item.heat || '')}`;
    wx.navigateTo({ url: `/pages/detail/index?${q}` });
  },

  onTapHotItem(e) {
    const idx = Number(e.currentTarget.dataset.index);
    this.openDetailByItem(this.data.visibleHot[idx]);
  },

  onTapResult(e) {
    const idx = Number(e.currentTarget.dataset.index);
    this.openDetailByItem(this.data.results[idx]);
  },

  onClearRecent() {
    fmt.clearRecentSearch();
    this.setData({ recent: [] });
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/index' }) });
    } else {
      wx.switchTab({ url: '/pages/home/index' });
    }
  },

  runSearch(raw) {
    const q = String(raw || '').trim();
    if (!q) {
      wx.showToast({ title: '请输入剧名', icon: 'none' });
      return;
    }
    const recent = fmt.pushRecentSearch(q);
    this.setData({
      submitted: q,
      suggests: [],
      recent,
      results: [],
      page: 1,
      hasMore: true
    });
    this.doSearch(true);
  },

  async doSearch(reset = false) {
    if (this.data.loading || (!reset && !this.data.hasMore)) return;
    this.setData({ loading: true });
    try {
      const page = reset ? 1 : this.data.page;
      const res = await api.search(this.data.submitted, page);
      const list = ((res && res.items) || []).map(fmt.slimCard);
      const patch = reset ? { results: list } : fmt.appendListPatch('results', this.data.results.length, list);
      this.setData(Object.assign(patch, {
        page: page + 1,
        hasMore: !!(res && res.more) && list.length > 0
      }));
    } catch (e) {
      wx.showToast({ title: e.message || '搜索失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
