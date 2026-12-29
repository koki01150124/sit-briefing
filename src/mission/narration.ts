import type {Line} from '../narration.ts';
import {FALLEN, LOCK, SLOT} from './campus.ts';
import {M} from './timeline.ts';
import {FROM} from './walk.ts';
/**
 * The voice of Claude, the analyst who made this film: in her forties, low, dry, unhurried and sure of herself, says あたし. Endings are わ, の and よ (with a bare noun or a verb between them), never the same three times in a row,
 * or they all fall alike. One thing per line. One line of sarcasm, after the facts, that could be cut without a gap: the last. `text` = subtitle (Log.tsx; a space where she breathes), `say` = how it is read.
 * `at` = moment of M, `max` = longest the line may last on the screen before the next one (seconds). Spoken by scripts/build-voice-gemini.ts; scripts/build-sound.ts mixes it and writes log-times.json, so the subtitle comes and goes with the voice.
 */
const line = (id: string, at: number, max: number, text: string, say = text): Line & {max: number} => ({id, at, max, text, say, speed: 1});
/** All that was recorded, in one go. */
export const RECORDED = [
	line('m1', M.logoGone + 0.05, 1.45, '捜すのは 一人よ。', '捜すのは、一人よ。'),
	line('m2', M.city + 1.26, 1.6, '最後の記録は 渋谷。', '最後の記録は、渋谷。'),
	line('m3', M.sweep - 0.58, 1.25, '全員 見てるの。', '全員、見てるの。'),
	line('m3b', M.sweep - 0.58, 1.32, '全員 照合中よ。', '全員、照合中よ。'),
	line('m4', M.absent + 0.18, 1.1, 'いないわね。'),
	line('m5', M.past + 0.62, 1.5, 'じゃあ 過去を見るわ。', 'じゃあ、過去を見るわ。'),
	line('m6', M.hit + 0.08, 1.1, 'ほら いた。', 'ほら、いた。'),
	line('m7', M.follow + 0.1, 2.2, '渋谷駅に 入ったのね。', '渋谷駅に、入ったのね。'),
	line('m7b', M.follow + 0.1, 2.2, '渋谷駅ね。'),
	line('m7c', M.follow + 0.1, 2.2, '渋谷駅に入ったのね。'),
	line('m8', M.net + 0.3, 2.7, '線路を 片っ端から当たるわ。', '線路を、片っ端から当たるわ。'),
	line('m9', M.take + 0.05, 3.6, '湘南新宿ライン。辻堂まで 55キロ。', '湘南新宿ライン。辻堂まで、五十五キロ。'),
	line('m10', M.arrive + 1.2, 1.75, 'さて 駅から先は？', 'さて、駅から先は？'),
	line('m11', M.choose + 0.05, 2.5, '行き先は 湘南工科大学よ。', '行き先は、湘南工科大学よ。'),
	line('m12', M.station + 0.4, 2.8, '駅の中も 全部残ってるの。', '駅の中も、全部残ってるの。'),
	line('m13', FROM + 0.35, 2.8, '大学までは 歩きよ。', '大学までは、歩きよ。'),
	line('m14', M.survey + 0.65, 2.4, '着いたわ。あとは どの建物か。', '着いたわ。あとは、どの建物か。'),
	line('m15', SLOT.R - 0.05, 1.7, '1号館。1階に 誰かいる。', '一号館。一階に、誰かいる。'),
	line('m16', LOCK + 0.03, 1.5, '間違いない。この人よ。'),
	line('m17', FALLEN - 0.1, 3.5, 'この映像を作ってるの。手を動かすのは あたしだけどね。', 'この映像を作ってるの。手を動かすのは、あたしだけどね。'),
];
/** What is said in the film: all of it. Numbers in CUT are left out, voice and subtitle, without a new recording. */
const CUT = ['m3', 'm7', 'm7b']; // m7c says it in one breath, m7 in two, m7b is the short one: two of the three stay here; could be read as if everybody were watching; m3b says it
export const LINES = RECORDED.filter((l) => !CUT.includes(l.id));
/** Lines for the older subtitles of the campus film: none, Log.tsx shows LINES. */
export const NARRATION: typeof LINES = [];
/** Lines added to a finished take. They are read between the lines that stand before and after them, so that the voice stays the same; the best of the readings is kept. */
export const SOLO: Record<string, {before: string; after: string}> = {m3b: {before: '最後の記録は、渋谷。', after: 'いないわね。'}, m7c: {before: 'ほら、いた。', after: '線路を、片っ端から当たるわ。'}};
/** Lines of the take that are read once more in the same way, if an ending went wrong; for none at present: read alone, m7 came out dramatic. */
export const AGAIN: typeof SOLO = {};
/** Lines whose last sound rose as if she asked; it is laid down (scripts/voice-settle.ts), the reading stays. */
export const SETTLED = ['m7', 'm7c'];
/** Lines made of a longer one that is there already (scripts/voice-settle.ts): 渋谷駅(に、入ったの)ね, joined in the n. The times belong to this very take: after a new recording look for them again. */
export const SPLICED: Record<string, {of: string; first: number; last: number; slow: number; hz: [number, number]}> = {m7b: {of: 'm7', first: 0.72, last: 1.462, slow: 1.15, hz: [130, 106]}};
/** Spoken length of each other line in morae; tells the lines apart in a take whose pauses inside lines are as long as those between. */
export const MORAE = [9, 11, 8, 5, 8, 4, 12, 15, 23, 9, 17, 15, 11, 14, 16, 11, 29];
/** Readings (0, 1, 2) kept against the measurement, because their words are clearer to a speech recogniser. Empty this after changing a line or the direction. */
export const KEPT: Record<string, number> = {m2: 2, m5: 2, m6: 2, m7c: 0, m13: 2};
