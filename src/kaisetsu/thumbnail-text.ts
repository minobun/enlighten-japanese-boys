// 1行に収まる最大の文字サイズ。全角を1文字ぶん、半角の英数字・記号を0.6文字ぶんと見積もる
export const fitThumbnailText = (text: string, maxSize: number, width: number): number => {
  const columns = Array.from(text).reduce((sum, ch) => sum + (/[\x20-\x7e]/.test(ch) ? 0.6 : 1), 0);
  return Math.min(maxSize, Math.floor(width / Math.max(columns, 1)));
};
