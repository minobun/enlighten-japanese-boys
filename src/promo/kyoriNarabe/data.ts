// 動画に出す都市。名前・国・緯度経度はゲーム本体の CITIES と同じ値を使い、
// 距離もゲームと同じ式(ハバーサイン、地球半径6371km)で出すので、画面の km はゲームと一致する。

export type Continent = "as" | "eu" | "af" | "na" | "sa" | "oc";

export type City = {
  name: string;
  country: string;
  lat: number;
  lon: number;
  continent: Continent;
};

export const CONTINENT_NAME: Record<Continent, string> = {
  as: "アジア",
  eu: "ヨーロッパ",
  af: "アフリカ",
  na: "北アメリカ",
  sa: "南アメリカ",
  oc: "オセアニア",
};

export const BASE: City = { name: "ロンドン", country: "イギリス", lat: 51.507, lon: -0.128, continent: "eu" };

export const cities = {
  tokyo: { name: "東京", country: "日本", lat: 35.69, lon: 139.692, continent: "as" },
  nairobi: { name: "ナイロビ", country: "ケニア", lat: -1.292, lon: 36.822, continent: "af" },
  newYork: { name: "ニューヨーク", country: "アメリカ", lat: 40.713, lon: -74.006, continent: "na" },
  seoul: { name: "ソウル", country: "韓国", lat: 37.567, lon: 126.978, continent: "as" },
  paris: { name: "パリ", country: "フランス", lat: 48.857, lon: 2.352, continent: "eu" },
  sydney: { name: "シドニー", country: "オーストラリア", lat: -33.869, lon: 151.209, continent: "oc" },
} satisfies Record<string, City>;

export const MAX_KM = 20038;

const rad = (x: number) => (x * Math.PI) / 180;

export const kmFromBase = (c: City): number => {
  const s =
    Math.sin(rad(c.lat - BASE.lat) / 2) ** 2 +
    Math.cos(rad(BASE.lat)) * Math.cos(rad(c.lat)) * Math.sin(rad(c.lon - BASE.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(s));
};

export const fmt = (n: number) => Math.round(n).toLocaleString("ja-JP");
