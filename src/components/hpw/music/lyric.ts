// 歌词文本处理
//
// 网易云的歌词有两种形态：
//   1) 官方译文直接拼在原文后面：「原文 (译文)」——直接拆开就能用
//   2) 这首歌压根没有译文（tlyric 为空）——LRC 里只有原词，那就只显示原词
// 不做机器翻译：翻了也不是官方的，显示成小字反而误导。

export interface SplitLine {
  orig: string
  trans: string
}

/** 把一行拆成「原文 + 官方译文」；括号里不是中文（feat. / Live / Remix）就整行保留 */
export function splitLine(raw: string): SplitLine {
  const match = raw.match(/^(.*?)\s*[（(]([^()（）]*)[)）]\s*$/)
  if (!match) return { orig: raw, trans: '' }
  const orig = match[1].trim()
  const trans = match[2].trim()
  if (!orig || !trans) return { orig: raw, trans: '' }
  const cjk = (trans.match(/[\u4e00-\u9fa5]/g) || []).length
  const latin = (trans.match(/[A-Za-z]/g) || []).length
  if (cjk < 2 || cjk < latin) return { orig: raw, trans: '' }
  return { orig, trans }
}
