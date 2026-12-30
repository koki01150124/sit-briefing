# SIT Briefing

渋谷のスクランブル交差点から湘南工科大学（SIT）まで、一人の人物を追いかける51秒のSF風映像です。
実在の街のデータを three.js で描き、Remotion で動画にしています。撮影も動画生成AIも使っていません。

**完成映像：[Releases](https://github.com/koki01150124/sit-briefing/releases/latest) から見られます（1920×1080、51秒、音あり）。**

https://github.com/user-attachments/assets/567c2cc9-d28c-443f-a3da-eac934e9bfb0

*A 51-second sci-fi surveillance film that follows one person from Shibuya to the Shonan Institute of Technology, drawn entirely in code from open city data (PLATEAU, OpenStreetMap) with three.js and Remotion.*

| | |
|---|---|
| ![何もない所から組み上がる渋谷の街](docs/images/city.jpg) | ![過去の記録の中で見つかった人物](docs/images/crossing.jpg) |
| ![関東の鉄道網から経路を探す](docs/images/railways.jpg) | ![湘南新宿ラインを疾走する](docs/images/train.jpg) |
| ![辻堂駅の構内](docs/images/station.jpg) | ![大学の1号館を透かして見つける](docs/images/found.jpg) |

> [!WARNING]
> 映像には激しい点滅があります。光の刺激が苦手な方はご注意ください。

個人制作の作品で、大学や各サービスの公式のものではありません。登場人物、過去の記録、時刻は架空で、建物の内部は推定を含みます。

## 作り方

| 役割 | 使ったもの |
|---|---|
| 街、建物、駅、鉄道 | [PLATEAU](https://www.mlit.go.jp/plateau/)、[OpenStreetMap](https://www.openstreetmap.org/)、国土数値情報、地理院タイル |
| 描画 | [three.js](https://threejs.org/) と自作のシェーダー |
| 動画への書き出し | [Remotion](https://www.remotion.dev/) |
| 声 | Gemini のAI音声 |
| 曲と効果音 | TypeScript で合成（外部の音素材なし） |
| コード | [Claude Code](https://claude.com/product/claude-code) に指示して作成 |

映像と音は同じ時間割（[src/mission/timeline.ts](src/mission/timeline.ts)）を読むので、場面の時刻を変えると効果音と字幕もついてきます。

## 動かす

必要なもの：Node.js 24 以上と、WebGL が動く GPU。空き容量は `node_modules` だけで約2GB使います。

```bash
git clone https://github.com/koki01150124/sit-briefing.git
cd sit-briefing
sudo apt install libnspr4 libnss3 libasound2t64   # Ubuntu / WSL2。書き出しに使う Chrome に必要
npm ci
npm run sound     # 曲、効果音、声を合わせる -> public/audio/mix-mission.wav
npm run render    # 書き出す -> out/shonan-it-mission.mp4
```

街のデータと録音済みの声は入っているので、APIキーは要りません。Chrome は初回の書き出しのときに自動でダウンロードされます（約100MB）。

1コマだけ確かめるとき：

```bash
COMP=Mission ./stills.sh out/check 300,900 '{"quality":"E","ssaa":1,"subframes":2}'
```

### 確認した環境

| 項目 | 内容 |
|---|---|
| OS | Windows の WSL2（Ubuntu 24.04） |
| CPU | Intel Core i7-9700K |
| GPU | NVIDIA GeForce RTX 2060 SUPER（8GB） |
| メモリ | WSL に約8GB |
| Node.js | 24.24 |
| 書き出し時間 | 51秒の全編で約3分 |

ほかの環境では試していません。メモリが8GBほどの場合、書き出しを同時に2つ動かすと落ちることがあるので、1つずつ動かしてください。

### 声を録り直す

セリフを変えて声を録り直すときだけ、`.env.example` を `.env` に写して Gemini のAPIキーを入れます。

## 構成

| 場所 | 内容 |
|---|---|
| `src/mission/` | 完成版（`Mission`）の時間割、台本、場面、画面の文字 |
| `src/approach/` | 渋谷の組み上げ、交差点、鉄道網、電車 |
| `src/station/` | 辻堂駅の構内 |
| `src/scene/` | 描画の流れとシェーダー |
| `src/search/`、`src/sites/` | 完成版の前に作った短い版（`Search`、`Campus`、`Briefing`）。完成版も一部を使う |
| `scripts/` | データの変換、音の合成、声の録音と測定 |
| `public/` | 加工済みの街のデータと画像 |

場面ごとの調整箇所や、採用しなかった案の見方は [制作メモ](docs/production-notes.md) にあります。

## ライセンス

コードは [MIT](LICENSE) です。**街のデータ、画像、ロゴは MIT ではなく**、それぞれの提供元の条件に従います。出典と、どこまでが実データでどこからが演出かは [CREDITS.md](CREDITS.md) に書いています。

Remotion には独自のライセンスがあり、会社で使う場合は有料になることがあります。[Remotion のライセンス](https://www.remotion.dev/docs/license)を確認してください。

演出は YouTube チャンネル「[AI検証チャンネル - Claude Code & ChatGPT](https://www.youtube.com/@mirudake-ai)」の作例を、最後のロゴの現れ方はゲーム「ゼンレスゾーンゼロ」を参考にしています。どちらも映像、画像、音の素材は使っていません。
