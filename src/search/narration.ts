import type {Line} from '../narration.ts';
/** `max` = longest the line may last before the next hit (seconds). */
export const NARRATION: (Line & {max: number})[] = [
	{id: 's1', at: 0.25, text: '辻堂駅から、捜索を開始。', say: '辻堂駅から、捜索を開始。', speed: 1, max: 1.75},
	{id: 's2', at: 3, text: '湘南工科大学へ進入。', say: '湘南工科大学へ進入。', speed: 1, max: 1.85},
	{id: 's3', at: 5.75, text: '工学部を照合。', say: '工学部を照合。', speed: 1, max: 1.5},
	{id: 's4', at: 8.7, text: '該当なし。', say: '該当なし。', speed: 1, max: 0.8},
	{id: 's5', at: 9.6, text: '情報学部に反応。', say: '情報学部に反応。', speed: 1, max: 1.4},
	{id: 's6', at: 10.95, text: '1階、AI R&D Center。', say: '一階、エーアイ、アールアンドディーセンター。', speed: 1, max: 1.95},
	{id: 's7', at: 13, text: '室内を走査。', say: '室内を走査。', speed: 1, max: 1.5},
	{id: 's8', at: 15.45, text: '対象を発見。', say: '対象を発見。', speed: 1, max: 1.4},
];
