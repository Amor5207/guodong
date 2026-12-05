const api = require('../../utils/api');
const { EMOJI_LIST, parseEmojiSegments } = require('../../utils/emoji');

function mapComment(it = {}) {
  const user = it.user || it.author || '热心剧友';
  const imgs = Array.isArray(it.images)
    ? it.images.map(x => (typeof x === 'string' ? x : (x && (x.url || x.src)) || '')).filter(Boolean)
    : [];
  const text = it.text || it.content || '';
  return {
    id: String(it.id || it.commentId || ''),
    user,
    avatar: it.avatar || '',
    avatarChar: String(user).slice(0, 1),
    text,
    segments: parseEmojiSegments(text),
    timeText: it.timeText || it.time || '',
    likes: Number(it.likes || it.diggCount || 0),
    liked: !!it.liked,
    replyCount: Number(it.replyCount || it.reply_count || 0),
    images: imgs,
    replies: [],
    repliesOpen: false,
    repliesLoading: false,
    repliesCursor: '',
    repliesMore: false
  };
}

Component({
  options: { styleIsolation: 'apply-shared' },

  properties: {
    show: { type: Boolean, value: false },
    seriesId: { type: String, value: '' },
    vid: { type: String, value: '' },
    title: { type: String, value: '评论' },
    theme: { type: String, value: 'light' }
  },

  data: {
    items: [],
    total: 0,
    loading: false,
    hasMore: false,
    offset: 0,
    inputText: '',
    sending: false,
    uploadingImg: false,
    replyTarget: null,
    showEmoji: false,
    emojiList: EMOJI_LIST,
    attachedImages: [] // [{ web_uri, url, width, height, format, image_type }]
  },

  observers: {
    'show, seriesId, vid'(show, seriesId) {
      if (show && seriesId) {
        this.setData({ replyTarget: null, inputText: '', showEmoji: false, attachedImages: [] });
        this.loadComments(true);
      }
    }
  },

  methods: {
    noop() {},

    onClose() {
      this.setData({ showEmoji: false });
      this.triggerEvent('close');
    },

    async loadComments(reset = false) {
      if (this.data.loading) return;
      const offset = reset ? 0 : this.data.offset;
      this.setData({ loading: true });
      try {
        const res = await api.comments({
          id: this.data.seriesId,
          vid: this.data.vid,
          offset
        });
        const list = ((res && res.items) || []).map(mapComment);
        const merged = reset ? list : this.data.items.concat(list);
        this.setData({
          items: merged,
          total: (res && res.total) || merged.length,
          hasMore: !!(res && (res.has_more || res.more)),
          offset: merged.length
        });
      } catch (e) {
        wx.showToast({ title: e.message || '评论加载失败', icon: 'none' });
      } finally {
        this.setData({ loading: false });
      }
    },

    async onToggleLike(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const ridx = e.currentTarget.dataset.rindex;
      const isReply = ridx !== undefined && ridx !== '';
      const item = isReply ? (this.data.items[idx] && this.data.items[idx].replies[Number(ridx)]) : this.data.items[idx];
      if (!item || !item.id) return;
      const nextLiked = !item.liked;
      const nextLikes = Math.max(0, item.likes + (nextLiked ? 1 : -1));
      const key = isReply ? `items[${idx}].replies[${Number(ridx)}]` : `items[${idx}]`;
      this.setData({
        [`${key}.liked`]: nextLiked,
        [`${key}.likes`]: nextLikes
      });
      try {
        await api.commentLike({ commentId: item.id, liked: nextLiked });
      } catch (err) {
        this.setData({
          [`${key}.liked`]: !nextLiked,
          [`${key}.likes`]: item.likes
        });
        wx.showToast({ title: err.message || '请先登录后再点赞', icon: 'none' });
      }
    },

    async onToggleReplies(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const item = this.data.items[idx];
      if (!item || !item.id) return;
      if (item.repliesOpen && item.replies.length) {
        this.setData({ [`items[${idx}].repliesOpen`]: false });
        return;
      }
      if (item.replies.length) {
        this.setData({ [`items[${idx}].repliesOpen`]: true });
        return;
      }
      await this.fetchReplies(idx, true);
    },

    async onMoreReplies(e) {
      const idx = Number(e.currentTarget.dataset.index);
      await this.fetchReplies(idx, false);
    },

    async fetchReplies(idx, reset = false) {
      const item = this.data.items[idx];
      if (!item || item.repliesLoading) return;
      this.setData({ [`items[${idx}].repliesLoading`]: true, [`items[${idx}].repliesOpen`]: true });
      try {
        const res = await api.commentReplies({
          seriesId: this.data.seriesId,
          vid: this.data.vid,
          commentId: item.id,
          cursor: reset ? '' : item.repliesCursor
        });
        const list = ((res && res.items) || []).map(mapComment);
        const merged = reset ? list : item.replies.concat(list);
        this.setData({
          [`items[${idx}].replies`]: merged,
          [`items[${idx}].repliesCursor`]: (res && res.cursor) || '',
          [`items[${idx}].repliesMore`]: !!(res && (res.has_more || res.more))
        });
      } catch (err) {
        wx.showToast({ title: err.message || '加载回复失败', icon: 'none' });
      } finally {
        this.setData({ [`items[${idx}].repliesLoading`]: false });
      }
    },

    onStartReply(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const ridx = e.currentTarget.dataset.rindex;
      const isReply = ridx !== undefined && ridx !== '';
      const target = isReply ? (this.data.items[idx] && this.data.items[idx].replies[Number(ridx)]) : this.data.items[idx];
      if (!target || !target.id) return;
      this.setData({
        replyTarget: { id: target.id, user: target.user, parentIdx: idx }
      });
    },

    onCancelReply() {
      this.setData({ replyTarget: null });
    },

    onToggleEmoji() {
      this.setData({ showEmoji: !this.data.showEmoji });
    },

    onPickEmoji(e) {
      const code = e.currentTarget.dataset.code || '';
      if (!code) return;
      this.setData({ inputText: (this.data.inputText || '') + code });
    },

    onChooseImage() {
      if (this.data.uploadingImg) return;
      if (this.data.attachedImages.length >= 3) {
        wx.showToast({ title: '最多添加 3 张图片', icon: 'none' });
        return;
      }
      wx.chooseMedia({
        count: 3 - this.data.attachedImages.length,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        sizeType: ['compressed'],
        success: async res => {
          const files = (res && res.tempFiles) || [];
          if (!files.length) return;
          this.setData({ uploadingImg: true });
          wx.showLoading({ title: '上传图片中...' });
          const fs = wx.getFileSystemManager();
          const uploaded = [];
          try {
            for (const f of files) {
              const b64 = fs.readFileSync(f.tempFilePath, 'base64');
              const up = await api.commentUpload({
                name: 'comment.jpg',
                mime: 'image/jpeg',
                data: b64
              });
              if (up && up.url) {
                uploaded.push({
                  web_uri: up.web_uri || up.url,
                  url: up.url,
                  width: up.width || 0,
                  height: up.height || 0,
                  format: '',
                  image_type: 1
                });
              }
            }
            if (uploaded.length) {
              this.setData({
                attachedImages: this.data.attachedImages.concat(uploaded)
              });
            }
          } catch (err) {
            wx.showToast({ title: err.message || '图片上传失败（需先登录）', icon: 'none' });
          } finally {
            wx.hideLoading();
            this.setData({ uploadingImg: false });
          }
        }
      });
    },

    onRemoveAttach(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const next = this.data.attachedImages.slice();
      next.splice(idx, 1);
      this.setData({ attachedImages: next });
    },

    onPreviewImg(e) {
      const { current, urls } = e.currentTarget.dataset;
      if (current && urls && urls.length) {
        wx.previewImage({ current, urls });
      }
    },

    onInput(e) {
      this.setData({ inputText: e.detail.value });
    },

    async onSend() {
      const text = (this.data.inputText || '').trim();
      const images = this.data.attachedImages || [];
      if ((!text && !images.length) || this.data.sending) return;
      this.setData({ sending: true });
      try {
        const rt = this.data.replyTarget;
        const payload = { text, images, emojiScene: images.length ? 0 : 1 };
        if (rt && rt.id) {
          await api.commentReply(Object.assign({
            seriesId: this.data.seriesId,
            vid: this.data.vid,
            commentId: rt.id
          }, payload));
          const pIdx = rt.parentIdx;
          this.setData({ inputText: '', replyTarget: null, attachedImages: [], showEmoji: false });
          wx.showToast({ title: '回复已发送', icon: 'success' });
          if (typeof pIdx === 'number' && this.data.items[pIdx]) {
            this.setData({ [`items[${pIdx}].replyCount`]: (this.data.items[pIdx].replyCount || 0) + 1 });
            this.fetchReplies(pIdx, true);
          }
        } else {
          await api.sendComment(Object.assign({
            id: this.data.seriesId,
            vid: this.data.vid
          }, payload));
          this.setData({ inputText: '', attachedImages: [], showEmoji: false });
          wx.showToast({ title: '评论已发送', icon: 'success' });
          this.loadComments(true);
        }
      } catch (e) {
        wx.showToast({ title: e.message || '请先登录后再发表评论', icon: 'none' });
      } finally {
        this.setData({ sending: false });
      }
    }
  }
});
