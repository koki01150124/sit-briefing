# 出典・ライセンス

| データ | 提供 | 用途 | 表記 |
|---|---|---|---|
| 3D都市モデル(Project PLATEAU)藤沢市 2025年度 | 国土交通省 | 建物 19,970 棟の外形と高さ | 「3D都市モデル(Project PLATEAU)(国土交通省)を加工して作成」 |
| OpenStreetMap | OpenStreetMap contributors (ODbL) | 道路・線路・施設名、茅ヶ崎市側の建物 13,120 棟 | © OpenStreetMap contributors |
| Gemini TTS(`gemini-3.8-flash-tts`、声 Vindemiatrix) | Google | 湘南工科大学版のナレーション(AI音声) | - |
| IBM Plex Mono / IBM Plex Sans JP / Barlow Condensed | 各作者 (SIL OFL 1.1) | HUD | - |

キャンパス版は大学を中心に取り直したデータで、PLATEAU 21,333 棟 + OSM 5,448 棟。校舎名・敷地・海岸線は OSM、校舎の高さは PLATEAU。
敷地面積は OSM の敷地境界から計算した値で、大学の公表値ではありません。

以前の版には VOICEVOX を使っていて、公開するときはそれぞれの表記が必須です。
`out/shonan-it-briefing-narrated-kyushu-sora.mp4` は「VOICEVOX:九州そら」。クレジット表記で商用・非商用とも利用可(規約: https://zunko.jp/con_ongen_kiyaku.html)。
男性の声の版(`out/shonan-it-briefing-narrated-male.mp4`)は「VOICEVOX:青山龍星」。こちらは個人ならクレジット表記で商用・非商用とも利用可。企業が関わる場合は、ななはぴ(https://v.seventhh.com/contact/)への事前確認が必要です。

ロゴ画像(`public/logo/lockup.png`)は依頼者から提供されたもの。各ロゴの権利はそれぞれの権利者にあります。

効果音・音楽はすべて `scripts/build-audio.ts` による合成で、外部素材は使っていません。

## 実データではないもの(演出)

「私を探す」版では、1号館の外形と高さは PLATEAU、AI R&Dセンターが1号館1階にあることは大学の発表(https://digitalpr.jp/r/44943 )によります。
室内は提供された写真2枚をもとに再現したもので、1階の中での位置と寸法は推定、ほかの人物・人数・一致率・階の高さは架空です。ナレーションは `gemini-3.8-flash-lite-tts`。

- 屋上設備、窓とその明かり
- 海面の波の模様(海岸線と砂浜の形は実データ)
- 車・人の光点と列車の位置(道路・線路の形は実データ)
- 茅ヶ崎市側の建物のうち、OSM に階数・高さがないものの高さ(5.8〜8.2 m と仮定)
- 地形の起伏は省略し、全建物を同じ高さの地面に置いている
専攻と建物の対応(A館・4号館・5号館・9号館・1号館)は、大学の2026年8月2日オープンキャンパス資料(https://www.shonan-it.ac.jp/media/2026oc_0802_program_all_fix_web.pdf )の地図によります。建物ごとの一致率と速度は演出です。
辻堂駅から正門までの経路は、利用者が指定した Google マップの徒歩ルート(21分、1.5 km)と同じ道を OSM の道路データ上でたどったものです。細い道では建物に触れないよう数メートル以内で位置を調整しています。Google マップの画像やデータは使っていません。構内の通り道と1号館への入り方は演出です。

長い版(`out/shonan-it-mission.mp4`)の演出は、YouTube チャンネル「見るだけAI」(https://www.youtube.com/@mirudake-ai )の作例を参考にしています。主に https://youtu.be/T7DA5wbz08w 、https://youtu.be/znuQaoy1yJg 、https://youtube.com/shorts/lHjtIsZvlfI 。映像・画像・音の素材は使っていません。
辻堂駅の構内は、ホームの外形、改札の位置、南北自由通路とその幅、南口の階段、エレベーターの位置を OSM(2026年12月27日時点)から、駅舎とホーム屋根の外形、ホーム階段の位置の手がかりを PLATEAU から取っています。床や天井の高さ、内壁、改札機の台数、照明、ベンチ、自動販売機、広告、案内板の文面と配置、人物は推定または演出です。
経路2・3は、比較の演出のために OSM の道路から計算したもので、Google マップの候補ではありません。道路・鉄道・海岸線の長さと建物数は、この映像用に切り出した範囲の集計です(鉄道は線路ごとの合計)。資料ボードの写真は、すべてこの映像自身の画面です。
作り方は同チャンネルの解説動画 https://www.youtube.com/watch?v=IM9h3sDfwfA と解説記事 https://mirudake-ai.com/articles/1hke4q も参考にしています。
台詞回し(語尾の散らし方、英語での演出指示)は同チャンネルの https://youtu.be/XGw_O7dMzs8 を参考にしています。台詞は書き下ろしです。
通信画面の宛先「621」は、ゲーム「ARMORED CORE VI FIRES OF RUBICON」(フロム・ソフトウェア)のブリーフィングへのオマージュです。ゲームの音声・映像は使っていません。
