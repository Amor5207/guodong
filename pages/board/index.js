const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');

Page({
  data: {
    theme: 'light',
    board: 'ranklist_hot_sc',
    title: '榜单',
    items: [],
    loading: false,
    hasMore: true,
    offset: 0,
    session: ''
  },

  onLoad(options) {
    this.setData({
      theme: app.globalData.theme,
      board: decodeURIComponent(options.board || 'ranklist_hot_sc'),
      title: decodeURIComponent(options.title || '榜单')
    });
    this.loadList(true);
  },

  onPullDownRefresh() {
    this.loadList(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadList(false);
  },

  async loadList(reset = false) {
    if (this.data.loading || (!reset && !this.data.hasMore)) return;
    this.setData({ loading: true });
    try {
      const res = await api.rank({
        board: this.data.board,
        offset: reset ? 0 : this.data.offset,
        session: reset ? '' : this.data.session
      });
      const list = ((res && res.items) || []).map(fmt.slimCard);
      const patch = reset ? { items: list } : fmt.appendListPatch('items', this.data.items.length, list);
      this.setData(Object.assign(patch, {
        offset: Number((res && res.next) || (this.data.offset + list.length)),
        session: (res && res.session) || this.data.session,
        hasMore: res ? res.more !== false && list.length > 0 : false
      }));
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
