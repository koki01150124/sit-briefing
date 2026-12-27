/**
 * Voice-over and subtitles (campus version).
 * scripts/build-voice.ts speaks `say` and writes the real lengths to narration-timing.json,
 * which both the subtitles and the audio ducking use.
 */
export type Line = {id: string; at: number; text: string; say: string; speed: number};
export const NARRATION: Line[] = [
	{id: 'n1', at: 0.45, text: '藤沢市、湘南工科大学。', say: '藤沢市、湘南工科大学。', speed: 1.1},
	{id: 'n2', at: 3.2, text: '辻堂海岸から進入。周辺をスキャン。', say: '辻堂海岸から進入。周辺をスキャン。', speed: 1.2},
	{id: 'n3', at: 6.3, text: '校舎の壁面を走査中。', say: '校舎の壁面を走査中。', speed: 1.15},
	{id: 'n4', at: 9.6, text: '目標捕捉。校舎、十四棟。', say: '目標捕捉。校舎、じゅうよんとう。', speed: 1.2},
];
