import { Audio, getStaticFiles, Sequence, staticFile } from "remotion";

// 紹介動画のナレーション。public/promo-audio/ の wav(scripts/promo-voice.sh で作る)を決まったフレームから鳴らす。
// ファイルが無ければ鳴らさずに書き出す。
export type VoiceLine = { at: number; file: string; text: string };

export const Voice: React.FC<{ lines: VoiceLine[]; volume?: number }> = ({ lines, volume = 1 }) => {
  const files = getStaticFiles();
  return (
    <>
      {lines.map((l) => {
        const path = `promo-audio/${l.file}`;
        if (!files.some((f) => f.name === path)) return null;
        return (
          <Sequence key={l.file} from={l.at} layout="none">
            <Audio src={staticFile(path)} volume={volume} />
          </Sequence>
        );
      })}
    </>
  );
};
