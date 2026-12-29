# 制作メモ

映像の概要と始め方は [README](../README.md)。ここには、版ごとの作り方と、場面ごとの調整箇所をまとめています。コマンドはすべてリポジトリの直下で実行します。

## 辻堂版と湘南工科大学版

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

出典は [CREDITS.md](../CREDITS.md)。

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


## 長い版(約51秒、完成版)

`out/shonan-it-mission.mp4`。21秒の「私を探す」版(標準の見た目)の前後に場面を足し、走行部分は時計を伸ばして使い回しています。

あらすじ: 監視者が一人の人物を捜索する。線路だけの渋谷に街を組み上げ、最終確認地点のスクランブル交差点へ飛び込んで、現在の通行人を照合するが対象はいない。過去の記録を遡って対象を見つけ、鉄道網を追跡して辻堂駅へ、さらに湘南工科大学1号館1階の AI R&D Center へ。対象は、この映像を Claude Code で作っている本人。氏名は出さない。

- 物語の文字(捜索記録): `src/mission/story.ts`(文と時刻)、`Log.tsx`(表示)
- 音: 声、効果音、場所ごとの環境音と、126BPMの曲(高い所から落ちる重いキック、拍ごとの薄い息のようなノイズ、奥で動かずに少しずつ厚くなる暗い和音だけ。途中で止めたり下げたりしない。`TUNE=step` で「ずっ・ず・て」と低音の入る版、`TUNE=bare` でキックと刻みだけ、`TUNE=bright` で和音とハイハットの入る版。この映像のために作ったもので、拍は発見の瞬間に合わせる)。曲は画面へ突入する瞬間に断ち切る。ほかの終わり方は `FINISH`(`fade`、`blow`、`still`、`logo`、`chord`、`thin`。説明は `build-sound.ts` にある)で選ぶ。声が鳴る間も曲や効果音は下げない(`DUCK=1` で下げる版になる)。台本は `src/mission/narration.ts`。字幕も同じ言葉で、`build-sound.ts` が書く `log-times.json` により声と同時に出て消える。声は3回録り、高さ、明るさ、語尾の下がり方を測って行ごとに選ぶ(`TAKES`、`KEPT`)。語尾が崩れた行だけの読み直しは `AGAIN`、読みはそのままで語尾の高さだけ下げるのは `SETTLED`(`scripts/voice-settle.ts`)。台本を変えたら `node scripts/build-voice-gemini.ts use Vindemiatrix mission`(文章を Gemini に送る)、時刻や速さを変えたら `node scripts/build-sound.ts` → `public/audio/mix-mission.wav`。効果音の時刻は場面の時刻から計算する
- 街の組み上げから交差点への飛行(カットなし): `src/approach/path.ts` の `FLY` `fly`。ビルの間を抜けて交差点へ一息に飛び込み、減速しながら横断歩道のすぐ上で止まる
- 過去の記録の群衆と密度の表示: `src/approach/crowd.ts` の `FULL`(記録にだけいる約2,600人)と `HEAT`(時刻)。密度は人の位置から計算し、交差点の中心から円で開いて、対象のいる所から広がる円で閉じる
- 記録を見ている間の時計(巻き戻して、大学で現在に戻る。時刻は架空): `src/mission/record.ts`
- 駅構内の本人の残像: `src/station/path.ts` の `footprints`(外の道の残像 `walk.ts` の `ghosts` に続く)
- 駅構内の質感の切り替え: 時刻は `src/station/path.ts` の `SKINS`(0 線だけ、1 質感、2 外の道路と同じ見た目)、描き方は `src/station/shaders.ts` の `bare` と `made`
- 交差点の照合、記録の巻き戻し、駅までの追跡(5.5〜16.5秒): `src/approach/crowd.ts`(人の動き、記録の時間、本人の足取り)、`CrossingHud.tsx`(表示)、カメラは `path.ts` の `low`
- 時間割と時計の伸縮: `src/mission/timeline.ts`(`M` が場面の時刻、`KEYS` が21秒版との対応)
- 渋谷の街を組み上げ、急上昇して鉄道網で路線を探し、線路沿いに辻堂へ移動する場面(0〜28.75秒): `src/approach/`。`path.ts`(カメラ、輪の広がり、移動)、`shaders.ts`(地球、写真、破線の建物、線路)、`scene.ts`(形)、`ApproachHud.tsx`(表示)、`geo.ts`(緯度経度と座標の変換)。組み上げの順は線路 → 道路・横断歩道 → 建物の枠 → 建物。冒頭のカメラは駅の南の線路の真上(`HUB` に向く)、高層ビルの屋上と同じ高さ(`EYE` 235 m)から見下ろす。線路に沿って秒速240 m(`CRUISE`)で前進しながら街を組み上げ、`BRAKE` から減速して止まる。組み上げの波は組み上げが始まる瞬間のカメラの足元(`transfer.ts` の `FROM`)から始まり、画面の下端から地平線へ、手前から順に進む(`front`)
- 渋谷の画像とデータ: `scripts/build-earth.sh <作業フォルダ>`(地理院タイルと NASA の画像 → `public/earth/`、ImageMagick が必要)、`node scripts/build-approach.ts`(PLATEAU と OSM → `public/data/shibuya.json`、`src/approach/line.json`)。入力のファイルと Overpass の問い合わせは `scripts/build-approach.ts` の冒頭
- 渋谷の画質(2.5〜18.2秒): `src/approach/quality.ts`。props の `quality` で A(改善前)、B(光とAO)、C(B+霞と輪郭線)、D(C+材質・発光部分のにじみ・粒子)、E(D の光で、建物は黒い面と白い輪郭線だけ。窓・屋上の設備・陰影なし)を切り替える。既定は E
- 長い版の HUD の部品と濃さ(枠、時計、高度の目盛り、左下の表、引き出し線): `src/hud/model.tsx`。文字の下に箱は敷かない。字幕の形は `src/mission/Log.tsx`
- HUD の大きさ・粗さ・走査線: `src/hud/Tube.tsx`、画面の湾曲の強さ: `src/hud/crt.ts` の `BEND`(長い版だけ)。横に走るノイズの回数: `src/mission/tear.ts`
- カメラの動き: `src/scene/rig.ts`。1カットはほぼ静止した1枚の画で、ごく遅く回り込み、寄り続ける。大きな動きは1回だけで、揺れや傾きは付けない。`shot` に `[いつ, どこへ, 1秒あたりの動き, 何秒かけて]` を並べる。別の場所へは動かず、段(`src/mission/zoom.ts`)で切り替える。指示は渋谷 `src/approach/path.ts`、地図 `src/mission/brief.ts`、大学 `src/mission/survey.ts`・`select.ts`
- 画面の文字: 長い版は英語の大文字だけ、字幕(`story.ts`)は日本語。ほかの版と共用する部品の言い換えは `src/hud/english.ts`
- 一瞬だけ見える実写: `src/approach/photo.ts`。`FLASHES` が時刻、`SHARE` が1コマごとの実写の割合。素材は `node scripts/build-photo.ts <作業フォルダ>` → `public/photo/`(PLATEAU 渋谷区2025 LOD2 の写真テクスチャと、地理院の航空写真)
- 渋谷の人と車: `src/approach/pixels.ts`。1人・1台を、細い線の上に立つ四角い点(ピン)で描き、後ろに軌跡の線を残す。位置は1秒に7.5回だけ、決まった歩幅(`HOP`: 人0.8m、車5m、電車8m)で飛び飛びに更新する。交差点の人の点の大きさは `src/approach/crowd.ts` の `SIZE`
- 渋谷の組み上げ(2.5〜3.3秒): 線路 → 道路 → 道路まわり → 建物 → 人・車・電車。0.12〜0.18秒差の波が画面の手前から奥へ広がり、約0.85秒で揃う(1つの波の長さは `path.ts` の `QUICK`)。波の起点は `src/approach/transfer.ts` の `FROM`。順番と速さは `src/mission/timeline.ts` と `src/approach/path.ts` の `sent`(1回目のスキャン)・`set`(2回目)、転送中の点群は `src/approach/transfer.ts`、輪郭を走る橙のノイズは `src/approach/shaders.ts` の `frameVert`(`0.055` が頻度)。歩道橋・高架・信号・街灯・バス停・街路樹は `node scripts/build-street.ts <Overpass の回答.json>` → `public/data/street.json`(高さは推定)
- 渋谷駅などの構内(1.8〜3.3秒): `src/approach/hall.ts`。線路と一緒にホーム、通路、階段、地下の線路が渋谷駅から外へ順に現れ、建物が建つと消える。元データは `node scripts/build-hall.ts <Overpass の回答.json>` → `public/data/hall.json`(各階の高さは推定)
- 渋谷の等高線(2.5〜5.5秒): `node scripts/build-relief.ts <標高タイルの作業フォルダ>` → `public/data/relief.json`(足りないタイルは取得する)。高さの強調は `src/approach/relief.ts` の `reliefAt`。交差点へ飛ぶあいだに平らへ戻る
- 場面ごとの速さ: `src/mission/tempo.ts` の `RATE`。「いないわね。」の前、「間違いない。」の前、ノートPCの画面の3か所は、初めて見る人のために一瞬遅くしている(延ばす長さは発見から突入までで曲の3拍分。変えるときは拍に合わせる)。止まって見える地図は最大2倍、街の組み上げのように手で合わせた所は等速。この節の秒数は `src/mission/timeline.ts` の `M` の時計で、画面の秒数ではない
- 鉄道網の検索: 広がる速さは `src/mission/timeline.ts` の `search` から `found` まで(約1秒)。検索前に地図が止まっている2秒は `STILL` で飛ばしている
- 冒頭の街の組み上げ: `--props` の `build` を `"scan"`(スキャンの波のあとに街が立つ)、`"place"`(採用した版。何もない所に、線路、駅、地形、道路、街路の物、建物を1つずつ上から置く。`src/approach/place.ts` の `LAY` が順番、長さ、落とす高さ)にする
- 渋谷から辻堂への移動(23〜27.25秒): `src/approach/transit.ts`(動きとカメラ)、`run.ts`(線路、駅、電車)。路線図から3段階で線路に降り、疾走して前の電車に追いつき、橙の窓に並んでから辻堂へ上昇する。線路は実際の経路を 1/12 に縮め、曲線を緩めたもの。比較用に他の案も残してある: `--props` の `transit` を `""`(元の飛行)、`"A"`(疾走のみ)、`"B"`(監視カメラの乗り継ぎ)、`"C"`(電車の追跡)、`"D"`(1本の線)にする。B の街 `public/data/stops.json` は `node scripts/build-stops.ts <Overpass の応答のフォルダ>` で作る
- 辻堂への到着から経路の照合まで: 電車が着いた街をそのまま上空で回り込み、カットなしで3本の経路の照合に移る(`src/mission/brief.ts`)。街を一度消して組み立て直す場面は `src/mission/timeline.ts` の `BUILT` で飛ばしている
- 辻堂駅から大学への移動: `src/mission/walk.ts`(動きとカメラ)、`walker.ts`(人の形、暗さ、切り口)、`WalkHud.tsx`。暗い街を駅からの波が照らし、本人の残像の列を追って正門へ着く。路面の細い横線と中央の破線、両脇の人(四角と細い棒)、看板、電柱と電線は `road.ts`(壁の位置だけ実データ、ほかは演出)。線がにじまないよう、この場面だけシャッターを短くしている。残像の顔と名前は出さない。元の移動より短く、全体の長さは `Root.tsx` が移動に合わせて決める。比較用の他の案は `--props` の `walk` で選べる: `""`(元の疾走)、`"A"`(残像のみ)、`"B"`(監視カメラ)、`"C"`(真上)、`"D"`(建物を直線で抜ける)、`"E"`(波のみ)
- 大学に着いてから最後まで: `src/mission/campus.ts`(流れと時刻)、`CampusHud.tsx`。旋回しながら校舎を走査し、そのまま1号館のほぼ真上へ回り込んで寄る(`abovePose`)。1階が橙の線で透けて見え、反応が出て、白い枠が本人を捕まえる(`LOCK`、枠は `CampusHud.tsx` の `Lock`)。走査の開始から画面に入るまでカットはない。そこから各階を抜けて落ち、本人の背中から胸へ貫通してノートPCの画面に入る。走査の波は面に沿った距離で進む(`survey.ts` の `CLIMB`、`shaders.ts` の `scanDist`)。ノートPCの形と画面(Remote Control でつないだ claude.ai/code のダークモードを写真を見て描いたもの)は `laptop.ts`、突入のカメラは `plunge.ts`。以前の終わり方と比較用の案は `--props` の `campus` で選べる: `""`(学科棟の照合、ロックと透視、資料ボードのある元の形)、`"A"`〜`"E"`、`"BDE"`
- 鉄道網と経路の探索(17.5〜24.5秒): `node scripts/build-network.ts <N02-24_RailroadSection.geojson> <N02-24_Station.geojson> <tracks.json>` → `public/data/network.json`。渋谷から線路に沿って何 m かを全路線で計算してあり、その順に光が広がる。路線の色は実際のラインカラーで、一覧は `src/approach/linecolours.ts`
- 冒頭のロゴ(まとめてフェードインし、画面全体が横の帯ごとにモザイクへ崩れて左右へ抜け、光る横線が走って線路が現れる。約0.2秒): `src/mission/Logos.tsx`。画像は `public/logo/lockup.png`
- 上空の場面: `brief.ts`(カメラと状態)、`MissionHud.tsx`(表示)。資料ボード: `Board.tsx`、`tiles.ts`
- 通りの直線での360度回転(元の移動 `walk: ""` だけ): `src/search/ride.ts` の `SPIN`(21秒版の時計)。21秒版には入らない
- 1号館1階の AI R&D Center: `src/mission/lab.ts`(壁、家具、人の位置)。1号館の北西側にあり、玄関ホール側がガラス張り、北の窓沿いにゼミ・プロジェクト・サーバー室、南にリフレッシュ・ミーティング・ライブラリー・展示が並ぶ。本人は西側のハイテーブルで北を向く。`Search` と比較用の他の案は、元の `src/search/room.ts` のまま
- 5つの学科棟を上空から順に照合して1号館を選ぶ場面(元の形 `campus: ""` だけ): `select.ts`(カメラ、建物を包む光、判定の時刻)、`SelectHud.tsx`
- 選んだ1号館をロックして壁を透かす場面(元の形だけ): `xray.ts`(走査面、階の輪郭、熱源の時刻)、`TargetHud.tsx`。室内は `src/search/interior.ts` の `through`
- 大学に着いたときの上昇と壁を登るスキャン: `survey.ts`(上空で旋回するカメラは `TURN`、光の帯は正門から2回走る)、`SurveyHud.tsx`(表示)。帯の見た目は `src/scene/shaders.ts` の `uBold`
- スキャンの決まり: 1点から始まり、物の表面を伝う(路面→壁を足元から→屋上)。どの縮尺でも画面に重ねる図形にはしない。`src/approach/transfer.ts` の `wayTo`(表面の道のり)と `wave`、起点と速さは `src/approach/path.ts` の `waveAt`
- 最後のロゴの現れ方: 2コマごとに見せ方が丸ごと切り替わり、巨大な断片、輪郭の切れ端、色の反転を経て定位置へ収まる(`src/mission/Found.ts`)。`--props '{"entry":"fade"}'` で元のフェードイン
- 最後のロゴの消え方: 街と一緒に黒へフェードアウトする(曲はその前、画面へ突入する瞬間に止まっている)。`--props '{"ending":"noise"}'` で、帯ごとにモザイクへ崩れて抜ける版(`src/mission/Lost.ts`)
- 階段状のデジタルな拡大(1段で一気に寄り、粗いブロックとノイズが出て、走査線が下りると鮮明になる): `src/mission/zoom.ts`。`FALL` 宇宙→渋谷の8段、`FIND` 交差点での発見、`MAP` 鉄道網、`INTO` 辻堂の地図から駅のホームへの5段、`LENS` `LOOK` 1号館のロックと透視。音も同じ時刻を読む
- 横に一瞬走るノイズ(画面が帯状に左右へずれ、色がにじみ、光の筋が走る。4〜5コマ): `src/mission/tear.ts` が時刻と形、`src/mission/Tear.tsx` が描画。HUDと字幕も一緒にずれる。拡大の段と、発見直前の静けさには入れない。音も同じ時刻を読む
- スキャンの帯が届いた所のノイズ(点の格子が欠け、2コマごとに変わり、2本目の帯か判定で元に戻る): `src/scene/shaders.ts` の `arrive`、学科棟の光の殻は `select.ts`。長さと点の間隔は `survey.ts` と `select.ts` の `noise`。`--props='{"noise":false}'` で切れる
- `render.sh` は途中の画像を PNG で受け渡す(既定の JPEG 品質80では細い線が崩れる)
- 辻堂駅の構内(42.5〜48.5秒): `src/station/`。`path.ts`(通り道とカメラ)、`model.ts`(形、案内板、人)、`StationHud.tsx`(構内図)。元データ `station.json` は `node scripts/build-station.ts [Overpass の応答.json]` で作る(ファイルを渡さなければ Overpass API に問い合わせる)
- 作り直す順: `node scripts/build-routes.ts` → (台本を変えたら `node scripts/build-voice-gemini.ts use Vindemiatrix mission` →)`node scripts/build-sound.ts` → (資料ボードの画像を変えるなら `./scripts/build-tiles.sh <作業フォルダ>` →)`./render-mission.sh`
- 長い版は音つき。無音にするには `src/mission/Mission.tsx` の `SOUND` を `false` にする
- 音と画のずれの確認: `node scripts/check-sync-mission.ts`
- 語尾の高さの確認: `node scripts/check-endings.ts`。台本は `src/mission/narration.ts`(語尾は「わ・の・よ」を軸に同じものを3回続けない、皮肉は最後の1行だけ)。話す速さは録音後に1.15倍(`PACE=1.5` などで変更)。行を書き換えたら `MORAE`(拍数)も直す

## git に入れていないもの

`out/`(完成動画)、`public/audio/*.wav`(`scripts/build-audio.ts` で作り直せる)、`assets/voice-gemini/`(音声サービスの生の返答)、`.env`(APIキー)。
取り出した直後は音の WAV がないので、`npm ci` のあと、完成版なら `node scripts/build-sound.ts`、ほかの版なら `node scripts/build-audio.ts`、同 `campus`、同 `search` を先に実行します。
