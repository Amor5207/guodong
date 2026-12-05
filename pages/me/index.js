const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');

function parseReservations(res) {
  if (!res) return [];
  const upcoming = Array.isArray(res.upcoming) ? res.upcoming : [];
  const online = Array.isArray(res.online) ? res.online : [];
  if (upcoming.length || online.length || res.upcoming || res.online) {
    const mapOne = (x, isOnline) => {
      const n = fmt.normalizeSeries(x);
      const reallyOnline = isOnline || n.count > 0;
      n.online = reallyOnline;
      n.isUpcoming = !reallyOnline;
      n.badge = fmt.reservationBadge(n);
      return n;
    };
    // 对齐 PC：待上线在前，已上线在后
    return upcoming.map(x => mapOne(x, false)).concat(online.map(x => mapOne(x, true)));
  }
  const fallback = Array.isArray(res.items) ? res.items : (Array.isArray(res) ? res : []);
  return fallback.map(x => {
    const n = fmt.normalizeSeries(x);
    n.badge = fmt.reservationBadge(n);
    return n;
  });
}

Page({
  data: {
    theme: 'light',
    accountReady: false,
    loggedIn: false,
    profile: null,
    avatarChar: '绿',
    kind: 'history',
    resFilter: 'all',
    allReservations: [],
    items: [],
    loading: false,
    showSoonModal: false,
    soonItem: null,
    soonReserved: true
  },

  _lastRefreshTs: 0,
  _ready: false,
  _seenSeq: { auth: -1, history: -1, fav: -1, resv: -1 },

  onShow() {
    const g = app.globalData;
    this.setData({ theme: g.theme });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().syncTab(4, { theme: g.theme, immersive: false, hidden: false });
    }
    const seq = g.syncSeq || {};
    const dirty = seq.auth !== this._seenSeq.auth ||
      seq.history !== this._seenSeq.history ||
      seq.fav !== this._seenSeq.fav ||
      seq.resv !== this._seenSeq.resv;
    if (this._ready && (dirty || Date.now() - this._lastRefreshTs > 30000 || !this.data.items.length)) {
      this._lastRefreshTs = Date.now();
      this.refreshAll();
    }
  },

  onReady() {
    this._ready = true;
    this._lastRefreshTs = Date.now();
    this.refreshAll();
  },

  onPullDownRefresh() {
    this._lastRefreshTs = Date.now();
    this.refreshAll().finally(() => wx.stopPullDownRefresh());
  },

  async refreshAll() {
    const seq = app.globalData.syncSeq || {};
    this._seenSeq = { auth: seq.auth || 0, history: seq.history || 0, fav: seq.fav || 0, resv: seq.resv || 0 };
    const me = await app.refreshMe();
    this.setData({
      accountReady: true,
      loggedIn: !!(me && me.loggedIn),
      profile: (me && me.profile) || null,
      avatarChar: (me && me.loggedIn && me.profile && me.profile.name) ? String(me.profile.name).slice(0, 1) : '绿'
    });
    await this.loadCurrentList();
  },

  filterReservations(all, filter) {
    if (filter === 'online') return all.filter(it => !!it.online);
    if (filter === 'upcoming') return all.filter(it => !it.online);
    return all;
  },

  async loadCurrentList() {
    const { kind, resFilter } = this.data;
    this.setData({ loading: true });
    try {
      let list = [];
      if (kind === 'history') {
        const res = await api.historyList(50).catch(() => null);
        const raw = (res && (res.items || res)) || [];
        const src = Array.isArray(raw) && raw.length ? raw : fmt.getLocalHistory();
        list = src.map(x => {
          const n = fmt.normalizeSeries(x);
          n.badge = fmt.libraryMeta(n);
          return n;
        });
      } else if (kind === 'favorites') {
        const res = await api.favoritesList().catch(() => null);
        const raw = (res && (res.items || res)) || [];
        list = Array.isArray(raw) ? raw.map(fmt.normalizeSeries) : [];
      } else if (kind === 'reservations') {
        const res = await api.reservationsList().catch(() => null);
        const all = parseReservations(res);
        this.setData({ allReservations: all });
        list = this.filterReservations(all, resFilter);
      }
      this.setData({ items: list });
    } finally {
      this.setData({ loading: false });
    }
  },

  onSwitchKind(e) {
    const kind = e.currentTarget.dataset.kind;
    if (kind === this.data.kind) return;
    this.setData({ kind, resFilter: 'all', items: [] });
    this.loadCurrentList();
  },

  onSwitchResFilter(e) {
    const f = e.currentTarget.dataset.filter;
    if (f === this.data.resFilter) return;
    const items = this.filterReservations(this.data.allReservations || [], f);
    this.setData({ resFilter: f, items });
  },

  onLongPressItem(e) {
    const item = (e.detail && e.detail.item) || {};
    if (!item.id) return;
    wx.vibrateShort({ type: 'medium', fail() {} });
    const kind = this.data.kind;
    const title = item.title ? `《${item.title}》` : '该剧集';

    if (kind === 'history') {
      wx.showModal({
        title: '删除观看记录？',
        content: `${title}将从观看历史中删除。`,
        confirmColor: '#e5484d',
        confirmText: '删除',
        success: async r => {
          if (!r.confirm) return;
          fmt.removeLocalHistory(item.id);
          app.markDirty('history');
          api.historyDelete(item.id).catch(() => {});
          this.setData({
            items: this.data.items.filter(x => String(x.id) !== String(item.id))
          });
          wx.showToast({ title: '已删除观看记录', icon: 'none' });
        }
      });
    } else if (kind === 'favorites') {
      wx.showModal({
        title: '取消追剧？',
        content: `${title}将从我的追剧中移除。`,
        confirmColor: '#e5484d',
        confirmText: '取消追剧',
        success: async r => {
          if (!r.confirm) return;
          try {
            app.markDirty('fav');
          await api.favoriteSet(item.id, false);
            this.setData({
              items: this.data.items.filter(x => String(x.id) !== String(item.id))
            });
            wx.showToast({ title: '已取消追剧', icon: 'none' });
          } catch (err) {
            wx.showToast({ title: (err && err.message) || '操作失败，请重试', icon: 'none' });
          }
        }
      });
    } else if (kind === 'reservations') {
      wx.showModal({
        title: '取消预约？',
        content: `${title}将从我的预约中移除。`,
        confirmColor: '#e5484d',
        confirmText: '取消预约',
        success: async r => {
          if (!r.confirm) return;
          try {
            app.markDirty('resv');
          await api.reservationSet(item.id, false);
            const nextAll = (this.data.allReservations || []).filter(x => String(x.id) !== String(item.id));
            this.setData({
              allReservations: nextAll,
              items: this.filterReservations(nextAll, this.data.resFilter)
            });
            wx.showToast({ title: '已取消预约', icon: 'none' });
          } catch (err) {
            wx.showToast({ title: (err && err.message) || '操作失败，请重试', icon: 'none' });
          }
        }
      });
    }
  },

  noop() {},

  onTapUpcoming(e) {
    const item = (e.detail && e.detail.item) || {};
    if (!item.id) return;
    this.setData({
      showSoonModal: true,
      soonItem: item,
      soonReserved: true
    });
  },

  onCloseSoonModal() {
    this.setData({ showSoonModal: false, soonItem: null });
  },

  async onToggleSoonReserve() {
    const item = this.data.soonItem;
    if (!item || !item.id) return;
    const target = !this.data.soonReserved;
    if (!target) {
      const ok = await new Promise(resolve => {
        wx.showModal({
          title: '取消预约？',
          content: `《${item.title || '该剧'}》上线后将不再提醒。`,
          confirmColor: '#e5484d',
          confirmText: '取消预约',
          success: r => resolve(!!r.confirm),
          fail: () => resolve(false)
        });
      });
      if (!ok) return;
    }
    try {
      app.markDirty('resv');
          await api.reservationSet(item.id, target);
      this.setData({ soonReserved: target });
      if (!target) {
        const nextAll = (this.data.allReservations || []).filter(x => String(x.id) !== String(item.id));
        this.setData({
          allReservations: nextAll,
          items: this.filterReservations(nextAll, this.data.resFilter),
          showSoonModal: false,
          soonItem: null
        });
      }
      wx.showToast({ title: target ? '已预约' : '已取消预约', icon: 'none' });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '操作失败，请重试', icon: 'none' });
    }
  },

  onGoLogin() {
    wx.navigateTo({ url: '/pages/login/index' });
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/home/index' });
  },

  onClearHistory() {
    wx.showModal({
      title: '清空观看历史？',
      content: '观看记录将被清除，追剧不受影响。',
      confirmColor: '#e5484d',
      confirmText: '清空',
      success: async r => {
        if (!r.confirm) return;
        fmt.clearLocalHistory();
        const prev = this.data.items.slice(0, 50);
        this.setData({ items: [] });
        try {
          app.markDirty('history');
          await Promise.allSettled(prev.map(it => it.id ? api.historyDelete(it.id) : null));
        } catch (_) {}
        wx.showToast({ title: '观看历史已清空', icon: 'none' });
      }
    });
  }
});
