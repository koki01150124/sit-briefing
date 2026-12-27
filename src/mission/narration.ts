import type {Line} from '../narration.ts';
import {M} from './timeline.ts';
/** The film has no voice for now. true = the lines below are spoken again (they belong to the earlier story: rewrite them, then run build-voice-gemini.ts). */
const VOICED = false;
/**
 * Who speaks: Claude, the analyst. Dry, tired, sure of herself. The endings are spread (わ・の・よ・ね・ない・noun), never the
 * same twice in a row, one thing per line, sarcasm aimed at the job, the speed and the seat.
 * `max` = longest the line may last before the next hit (seconds).
 */
const line = (id: string, at: number, max: number, text: string, say = text): Line & {max: number} => ({id, at, max, text, say, speed: 1});
export const LINES = [
	line('m1', M.title + 0.1, 1.9, '迷子の捜索よ。大人だけど。'),
	line('m2', M.map + 0.3, 6, '道路、鉄道、建物、海岸線。一人捜すのに、大げさね。'),
	line('m3', M.routes + 0.1, 5.1, '経路は三つ。歩いて21分。走る気は、ないらしいわ。', '経路は三つ。歩いて二十一分。走る気は、ないらしいわ。'),
	line('m4', M.ride + 0.1, 2.1, 'これでも、徒歩のつもり。'),
	line('m5', M.thermal + 0.15, 3.1, '熱でも暗視でも、映らない。影が薄いのね。'),
	line('m6', M.normal + 0.4, 1.9, 'やっと大学。遠いのよ。'),
	line('m7', M.checks[0] + 0.15, 1.35, 'まず工学部。勘だけど。'),
	line('m8', M.checks[3] + 1.1, 1.4, '四棟、全部外れ。', 'よんとう、全部外れ。'),
	line('m9', M.chosen + 0.15, 1.35, '情報学部。でしょうね。'),
	line('m10', M.xray + 1.35, 2.6, 'AI R&D Center。長い名前よ。', 'エーアイ、アールアンドディーセンター。長い名前よ。'),
	line('m11', M.person - 0.6, 2.5, '七人いるわ。全員、画面しか見てない。', 'しちにんいるわ。全員、画面しか見てない。'),
	line('m12', M.locked + 0.3, 2.9, 'いたわ。ずっと座ったまま。'),
	line('m13', M.board + 0.6, 2.7, '仕事中。そう見えるだけかも。'),
	line('m14', M.board + 3.6, 3.9, '働いてるのは、AIのほう。この動画もね。', '働いてるのは、エーアイのほう。この動画もね。'),
	line('m15', M.end + 0.25, 2.2, '以上。残業代は、出ないの。'),
];
export const NARRATION = VOICED ? LINES : [];
/** Lines added to a finished take, spoken alone: `pitch` brings the voice down to the others (check-endings.ts prints it), `pace` = speed. */
export const SOLO: Record<string, {pitch: number; pace: number}> = {};
/** Spoken length of each other line in morae; tells the lines apart in a take whose pauses inside lines are as long as those between. */
export const MORAE = [15, 30, 29, 11, 22, 12, 12, 11, 11, 23, 20, 12, 14, 22, 14];
