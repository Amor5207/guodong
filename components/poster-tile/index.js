Component({
  options: {
    styleIsolation: 'apply-shared'
  },

  properties: {
    item: { type: Object, value: {} },
    rank: { type: Number, value: 0 },
    badge: { type: String, value: '' }
  },

  methods: {
    onLongPress() {
      this._skipTap = true;
      setTimeout(() => { this._skipTap = false; }, 260);
      this.triggerEvent('longpress', { item: this.data.item || {} });
    },

    onTap() {
      if (this._skipTap) { this._skipTap = false; return; }
      const s = this.data.item || {};
      if (!s.id) return;
      if (s.isUpcoming === true && !(Number(s.count || s.episodes || 0) > 0)) {
        this.triggerEvent('tapupcoming', { item: s });
        return;
      }
      const q = [
        `id=${encodeURIComponent(s.id)}`,
        `title=${encodeURIComponent(s.title || '')}`,
        `cover=${encodeURIComponent(s.cover || '')}`,
        `count=${encodeURIComponent(String(s.count || s.episodes || 0))}`,
        `heat=${encodeURIComponent(s.heat || '')}`
      ].join('&');
      wx.navigateTo({
        url: `/pages/detail/index?${q}`,
        fail(err) {
          console.error('poster navigateTo fail', err);
        }
      });
    }
  }
});
