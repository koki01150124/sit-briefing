/** The search as its log: what the watcher does and finds, one short line at a time. No voice; the film is told by these. */
import {M} from './timeline.ts';

/** `hot` = a finding. A line stands until the next one, at most `len` seconds. */
export type Entry = {at: number; text: string; hot?: boolean; len?: number};
export const LOG: Entry[] = [
	{at: M.city + 0.05, text: '捜索対象 1名　氏名は未確認', len: 1.3},
	{at: M.city + 1.35, text: '最終確認地点　渋谷 スクランブル交差点', len: 1.7},
	{at: M.sweep - 0.4, text: '現在の通行人を照合', len: 1.35},
	{at: M.absent, text: '現在の渋谷に、対象はいない', hot: true, len: 1},
	{at: M.past + 0.05, text: '過去の記録を解析', len: 2.8},
	{at: M.hit, text: '記録の中に対象を発見', hot: true, len: 1.45},
	{at: M.follow, text: '対象は渋谷駅へ移動', len: 1.9},
	{at: M.net + 0.2, text: '鉄道網から移動経路を特定', len: 5.8},
	{at: M.take, text: '湘南新宿ラインで辻堂駅へ', hot: true, len: 2.6},
	{at: M.map + 0.3, text: '辻堂駅の周辺を再構築', len: 3.4},
	{at: M.routes, text: '下車後の足取りを照合', len: 1.9},
	{at: M.choose, text: '行き先は湘南工科大学', hot: true, len: 2.6},
	{at: M.station + 0.3, text: '駅構内の足取りを追跡', len: 3},
	{at: M.ride + 0.3, text: '大学までの足取りを追跡', len: 4.4},
	{at: M.survey + 0.6, text: '大学に到達　校舎を走査', len: 3},
	{at: M.checks[0], text: '学科棟を照合', len: 3},
	{at: M.chosen, text: '1号館と一致', hot: true, len: 1.4},
	{at: M.xray + 1.4, text: '1階 AI R&D Center に熱源 7', len: 2.4},
	{at: M.room + 0.4, text: '室内の7名を照合', len: 3},
	{at: M.locked, text: '対象を発見', hot: true, len: 2.6},
	{at: M.board + 0.6, text: '対象は Koki Watanabe', hot: true, len: 3},
	{at: M.board + 4, text: 'この映像の制作者', hot: true, len: 3.8},
	{at: M.end + 0.2, text: '対象は今、Claude Code でこの映像を作っている', hot: true, len: 2.4},
];
