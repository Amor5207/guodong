const { BASE_URL } = require('./api');
const BASE = `${BASE_URL}/shared/emoji`;
const EMOJI = {"微笑": 1, "偷笑": 2, "笑": 3, "什么": 4, "害羞": 5, "爱慕": 6, "飞吻": 7, "奸笑": 8, "尬笑": 9, "思考": 10, "撇嘴": 11, "做鬼脸": 12, "酷": 13, "翻白眼": 14, "惊呆": 15, "震惊": 16, "送心": 17, "委屈": 18, "快哭了": 19, "笑哭": 20, "哭": 21, "大笑": 22, "舔屏": 23, "怒": 24, "捂脸": 25, "吐": 26, "恐惧": 27, "抓狂": 28, "敬礼": 29, "石化": 30, "OK": 31, "赞": 32, "爱心": 33, "伤心": 34, "KISS": 35, "懂了": 36, "探究": 37, "重拳出击": 38, "吃瓜": 39, "盯": 40, "你细品": 41, "赶稿中": 42, "注意": 43, "饱了": 44, "码住": 45, "学会了": 46, "顶帖": 47, "求爆更": 48, "求关注": 49, "爽": 50, "鼓掌": 51, "没看够": 52, "送花": 53};

const EMOJI_LIST = Object.keys(EMOJI).map(name => ({
  name,
  code: '[' + name + ']',
  src: BASE + '/e' + EMOJI[name] + '.webp'
}));

function parseEmojiSegments(text) {
  const str = String(text || '');
  if (!str) return [];
  const segs = [];
  const re = /\[([^\[\]\r\n]{1,8})\]/g;
  let last = 0;
  let match;
  while ((match = re.exec(str)) !== null) {
    if (match.index > last) {
      segs.push({ type: 'text', value: str.slice(last, match.index) });
    }
    const name = match[1];
    const id = EMOJI[name];
    if (id) {
      segs.push({ type: 'emoji', name, src: BASE + '/e' + id + '.webp' });
    } else {
      segs.push({ type: 'text', value: match[0] });
    }
    last = match.index + match[0].length;
  }
  if (last < str.length) {
    segs.push({ type: 'text', value: str.slice(last) });
  }
  return segs;
}

module.exports = {
  EMOJI,
  EMOJI_LIST,
  parseEmojiSegments
};
