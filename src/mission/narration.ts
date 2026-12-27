import type {Line} from '../narration.ts';
import {M} from './timeline.ts';
/**
 * Who speaks: Claude, the analyst. Dry, tired, sure of herself. The endings are spread (わ・の・よ・ね・ない・noun), never the
 * same twice in a row, one thing per line, sarcasm aimed at the job, the speed and the seat.
 * `max` = longest the line may last before the next hit (seconds).
 */
const line = (id: string, at: number, max: number, text: string, say = text): Line & {max: number} => ({id, at, max, text, say, speed: 1});
export const NARRATION = [
	line('m0', 1.35, 1.6, '621、仕事だ。', 'ろくにーいち、仕事だ。'),
	line('m1', 3.25, 1.9, '迷子の捜索よ。大人だけど。'),
	line('m2', M.map + 0.3, 6, '道路、鉄道、建物、海岸線。一人捜すのに、大げさね。'),
	line('m3', M.routes + 0.1, 5.1, '経路は三つ。歩いて21分。走る気は、ないらしいわ。', '経路は三つ。歩いて二十一分。走る気は、ないらしいわ。'),
	line('m4', M.ride + 0.1, 2.1, 'これでも、徒歩のつもり。'),
	line('m5', M.thermal + 0.15, 3.1, '熱でも暗視でも、映らない。影が薄いのね。'),
	line('m6', M.normal + 0.4, 1.9, 'やっと大学。遠いのよ。'),
	line('m7', M.checks[0] + 0.4, 2, 'まず工学部。勘だけど。'),
	line('m8', M.checks[3] + 0.85, 1.55, '四棟、全部外れ。', 'よんとう、全部外れ。'),
	line('m9', M.checks[4] + 1.1, 2.2, '情報学部。でしょうね。'),
	line('m10', M.lift + 0.7, 3.1, 'AI R&D Center。長い名前よ。', 'エーアイ、アールアンドディーセンター。長い名前よ。'),
	line('m11', M.room + 0.4, 3.3, '七人いるわ。全員、画面しか見てない。', 'しちにんいるわ。全員、画面しか見てない。'),
	line('m12', M.locked + 0.3, 2.9, 'いたわ。ずっと座ったまま。'),
	line('m13', M.board + 0.6, 2.7, '仕事中。そう見えるだけかも。'),
	line('m14', M.board + 3.6, 3.9, '働いてるのは、AIのほう。この動画もね。', '働いてるのは、エーアイのほう。この動画もね。'),
	line('m15', M.end + 0.25, 2.2, '以上。残業代は、出ないの。'),
];
/** Lines added to a finished take, spoken alone: `pitch` brings the voice down to the others (check-endings.ts prints it), `pace` = speed. */
export const SOLO: Record<string, {pitch: number; pace: number}> = {m0: {pitch: 0.84, pace: 1.15}};
/** Spoken length of each other line in morae; tells the lines apart in a take whose pauses inside lines are as long as those between. */
export const MORAE = [15, 30, 29, 11, 22, 12, 12, 11, 11, 23, 20, 12, 14, 22, 14];
