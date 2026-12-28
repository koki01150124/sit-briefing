/** The search as cues: what is done and found, and when. Not shown: the words at the foot of the picture are those of the voice (narration.ts). */
import {M} from './timeline.ts';

/** `hot` = a finding. A line stands until the next one, at most `len` seconds. */
export type Entry = {at: number; text: string; hot?: boolean; len?: number};
export const LOG: Entry[] = [
	{at: M.logoGone + 0.03, text: '捜すのは、一人よ', len: 1.75},
	{at: M.city + 1.24, text: '最後の記録は、渋谷', len: 1.95},
	{at: M.sweep - 0.6, text: 'いま、全員見てる', len: 1.6},
	{at: M.absent + 0.1, text: 'いないわね', hot: true, len: 1.35},
	{at: M.past + 0.6, text: 'じゃあ、過去を見ましょう', len: 2.25},
	{at: M.hit, text: 'ほら、いた', hot: true, len: 1.45},
	{at: M.follow, text: '渋谷駅に、入ったみたい', len: 1.9},
	{at: M.net + 0.2, text: '線路を、しらみつぶしに当たるわ', len: 5.8},
	{at: M.take, text: '湘南新宿ライン　辻堂まで、55キロ', hot: true, len: 4.2},
	{at: M.arrive + 1.15, text: 'さて、駅から先は？', len: M.choose - M.arrive - 1.2},
	{at: M.choose, text: '行き先は、湘南工科大学ね', hot: true, len: 3.4},
	{at: M.station + 0.3, text: '駅の中も、全部残ってるのよ', len: 3},
	{at: M.ride + 0.3, text: '大学までは、歩いたらしい', len: 4.4},
	{at: M.survey + 0.6, text: '着いた　あとは、どの建物か', len: 3},
	{at: M.checks[0], text: '学科棟を照合', len: 3},
	{at: M.chosen, text: '1号館と一致', hot: true, len: 1.4},
	{at: M.xray + 1.4, text: '1階 AI R&D Center に熱源 7', len: 2.4},
	{at: M.room + 0.4, text: '室内の7名を照合', len: 3},
	{at: M.locked, text: '対象を発見', hot: true, len: 2.6},
	{at: M.board + 0.6, text: '対象の氏名を確認', hot: true, len: 3},
	{at: M.board + 4, text: 'この映像の制作者', hot: true, len: 3.8},
	{at: M.end + 0.2, text: '対象は今、Claude Code でこの映像を作っている', hot: true, len: 2.4},
];
