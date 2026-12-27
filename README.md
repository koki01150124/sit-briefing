# 辻堂 都市監視ブリーフィング

12秒 / 1920×1080 / 30fps。three.js + TypeScript + Remotion。

```bash
npm install
node scripts/build-audio.ts                          # 音を合成 -> public/audio/mix.wav
./render.sh render out/tsujido-briefing.mp4 --concurrency=3 --crf=15 --color-space=bt709 --audio-codec=aac --audio-bitrate=320k
./stills.sh out/check 24,150,220,300                 # 任意のフレームを確認用に書き出す
```

湘南工科大学版(ナレーション・字幕・ロゴ付き、15秒)は `COMP=Campus` を付ける(`stills.sh` も同じ)。

```bash
node scripts/build-voice-gemini.ts use Vindemiatrix   # ナレーション。.env に GEMINI_API_KEY が必要
node scripts/build-audio.ts campus                   # -> public/audio/mix-campus.wav
COMP=Campus ./render.sh render out/shonan-it-briefing-narrated.mp4 --concurrency=3 --crf=15 --color-space=bt709 --audio-codec=aac --audio-bitrate=320k
```

セリフを変えるときだけ `build-voice-gemini.ts` が必要。声の候補は `samples 声の名前` で聞き比べられる。VOICEVOX を使う場合は `build-voice.ts`(`src/sites/campus.ts` の `outro` にクレジットを足す)。生成済みの音声は `assets/voice/` にある。

「私を探す」版(1号館1階 AI R&D Center、21秒。辻堂駅 → 正門 → 工学部4専攻 → 情報学部、すべて地上の目線のワンカット)は `COMP=Search`。

```bash
node scripts/build-voice-gemini.ts use Vindemiatrix search   # Gemini の無料枠は1モデル1日10回・1分3回。LITE=all で軽量モデルを使う
node scripts/build-audio.ts search                           # -> public/audio/mix-search.wav
COMP=Search ./render.sh render out/shonan-it-search.mp4 --concurrency=3 --crf=15 --color-space=bt709 --audio-codec=aac --audio-bitrate=320k
```

| ファイル | 役割 |
|---|---|
| `src/timeline.ts` | カット、スキャン、ロックの時刻。**映像と音の両方がここを読む** |
| `src/sites/tsujido.ts` `src/sites/campus.ts` | 版ごとの設定(カメラワーク、スキャンの起点、ラベル、ロック対象) |
| `src/scene/shaders.ts` | 建物・スキャン・道路・仕上げのシェーダー |
| `src/scene/renderer.ts` | 描画の流れ(影、モーションブラー、ブルーム) |
| `src/hud/Hud.tsx` | HUD。数値は実際のカメラと都市データから計算 |
| `src/narration.ts` | セリフ、字幕、読み、話す速さ、開始時刻 |
| `src/hud/EndCard.tsx` | 最後のロゴ。画像は `public/logo/lockup.png` |
| `src/search/room.ts` | 1階の間取り、家具、人物の位置(`PEOPLE` の最後が探す相手) |
| `src/search/route.ts` | 地上の経路(正門までは指定の徒歩ルート)。`node scripts/check-route.ts` で建物との距離を確認 |
| `src/search/ride.ts` | 経路を走るカメラ、時刻と位置、視線、照合する専攻と建物、スピード表現 |
| `src/search/RideHud.tsx` | 走行中のHUD(速度、照合リスト、ルート地図) |
| `src/search/director.ts` | 室内のスキャンと建物が開く動き |
| `src/search/SearchHud.tsx` | 室内のHUD(検出、平面図、発見パネル) |
| `scripts/build-city.ts` | PLATEAU CityGML と OSM から `public/data/city.json` を作る |

`timeline.ts` の時刻を変えたら `build-audio.ts` を再実行してからレンダリングする。

`render.sh` と `stills.sh` は WSL2 + NVIDIA GPU 用の設定。`.chrome-libs/` は Chrome に必要な共有ライブラリの置き場で、
`sudo apt install libnspr4 libnss3 libasound2t64` を実行すれば不要になる。

出典は [CREDITS.md](CREDITS.md)。

## 演出違いの版

「私を探す」版は `--props='{"look":"neon"}'` のように演出を切り替えられます(経路・セリフ・音は共通)。まとめて書き出すには `./render-versions.sh`(一部だけなら `./render-versions.sh neon haze`)。設定は `src/looks.ts`。

| look | 演出 |
|---|---|
| (なし) | 標準。黒い街とオレンジの光 |
| `neon` | 光の床。路面への映り込み、シアンの光線、横に伸びる光 |
| `haze` | 砂塵。オレンジの霞、シルエット、横長画面、フィルム粒子 |
| `lidar` | 点群。街全体をレーザー計測の点で描く |
| `crt` | ブラウン管。緑一色の線画、残像、走査線 |
| `thermal` | 熱感知。サーマル配色、秒15コマ、ノイズ |
| `white` | 白い未来。白い模型の街に黒い線とオレンジ |


## 長い版(88秒)

`out/shonan-it-mission.mp4`。21秒の「私を探す」版(標準の見た目)の前後に場面を足し、走行部分は時計を伸ばして使い回しています。

- 時間割と時計の伸縮: `src/mission/timeline.ts`(`M` が場面の時刻、`KEYS` が21秒版との対応)
- 冒頭のロゴ(まとめてフェードイン・フェードアウト): `src/mission/Logos.tsx`。画像は `public/logo/lockup.png`
- 冒頭の通信画面: `src/mission/Call.tsx`(表示)、`call.ts`(乱れ、声の大きさ)。波形は音声から計算: `node scripts/build-levels.ts`(音声を作り直したら実行)
- 上空の場面: `brief.ts`(カメラと状態)、`MissionHud.tsx`(表示)。資料ボード: `Board.tsx`、`tiles.ts`
- 通りの直線での360度回転(33〜34.25秒): `src/search/ride.ts` の `SPIN`(21秒版の時計)。21秒版には入らない
- 5つの学科棟を上空から順に照合して1号館を選ぶ場面(39.6〜57.75秒): `select.ts`(カメラ、建物を包む光、判定の時刻)、`SelectHud.tsx`
- 選んだ1号館をロックして壁を透かす場面(50〜57秒): `xray.ts`(走査面、階の輪郭、熱源の時刻)、`TargetHud.tsx`。室内は `src/search/interior.ts` の `through`
- 最後に本人のノートPCの画面へ突入してロゴへ抜ける場面(80.5〜84秒): `plunge.ts`(カメラ、画面の絵、画素)、`PlungeHud.tsx`
- 大学に着いたときの上昇と壁を登るスキャン(35.75〜39.6秒): `survey.ts`(カメラ、光の帯)、`SurveyHud.tsx`(表示)。帯の見た目は `src/scene/shaders.ts` の `uBold`
- 辻堂駅の構内(21.5〜27.5秒): `src/station/`。`path.ts`(通り道とカメラ)、`model.ts`(形、案内板、人)、`StationHud.tsx`(構内図)。元データ `station.json` は `node scripts/build-station.ts [Overpass の応答.json]` で作る(ファイルを渡さなければ Overpass API に問い合わせる)
- 作り直す順: `node scripts/build-routes.ts` → `LITE=all node scripts/build-voice-gemini.ts use Vindemiatrix mission` → `node scripts/build-levels.ts` → `node scripts/build-audio.ts mission` → `./scripts/build-tiles.sh <作業フォルダ>` → `./render-mission.sh`
- 音と画のずれの確認: `node scripts/check-sync-mission.ts`
- 語尾の高さの確認: `node scripts/check-endings.ts`。台本は `src/mission/narration.ts`(同じ語尾を続けない、皮肉は強め)。話す速さは録音後に1.4倍(`PACE=1.5` などで変更)。行を書き換えたら `MORAE`(拍数)も直す

## git に入れていないもの

`out/`(完成動画)、`public/audio/*.wav`(`scripts/build-audio.ts` で作り直せる)、`assets/voice-gemini/`(音声サービスの生の返答)、`.env`(APIキー)。
取り出した直後は `npm ci` のあと、音の WAV がないので、`node scripts/build-audio.ts`、同 `campus`、同 `search`、同 `mission` を先に実行します。
