// 口の開閉で画像要素自体を載せ替えると、プレビューで立ち絵全体が一瞬消えることがある。
// 両方の素材を同じ順序で常に描画し、透明度だけで切り替える。
// 片方が未配置なら、ある方の画像を常に使う。
export const buildCharacterImageLayers = (
  bodyPath: string | undefined,
  closedPath: string | undefined,
  openPath: string | undefined,
  mouthOpen: boolean,
): { path: string; visible: boolean }[] => {
  const active = mouthOpen ? (openPath ?? closedPath) : (closedPath ?? openPath);
  const paths = [...new Set([bodyPath, closedPath, openPath].filter((p): p is string => p !== undefined))];
  return paths.map((path) => ({ path, visible: path === bodyPath || path === active }));
};
