/** The long film shows English capitals only; Japanese is kept for its subtitles (Log). The parts of the HUD it shares with the other films hold Japanese names: here is what it puts in their place. */
import {useContext} from 'react';
import {HudLook} from './Hud.tsx';
import {COND, JP} from './fonts.ts';

const WORDS: Record<string, string> = {
	'湘南工科大学': 'SHONAN INST. OF TECHNOLOGY', '辻堂駅': 'TSUJIDO STATION', '正門・本館': 'MAIN GATE', 'AI R&Dセンター': 'AI R&D CENTER',
	'工学部 工学科': 'FACULTY OF ENGINEERING', '情報学部': 'FACULTY OF INFORMATICS', '情報学科': 'INFORMATICS', '情報学部 情報学科': 'INFORMATICS',
	'機械システム工学専攻': 'MECHANICAL SYSTEMS ENG.', 'デザイン工学専攻': 'DESIGN ENG.', '電気電子情報工学専攻': 'ELECTRONICS & INFO ENG.', '共創工学専攻': 'CO-CREATION ENG.',
	'A館': 'BLDG A', '1号館': 'BLDG 1', '4号館': 'BLDG 4', '5号館': 'BLDG 5', '9号館': 'BLDG 9',
	'湘南新宿ライン': 'SHONAN-SHINJUKU LINE', '東急東横線・東海道線': 'TOYOKO / TOKAIDO LINE', '山手線・東海道線': 'YAMANOTE / TOKAIDO LINE', '直通': 'DIRECT', '横浜で乗換': 'VIA YOKOHAMA', '品川で乗換': 'VIA SHINAGAWA',
};
export const english = (s: string) => { const w = WORDS[s]; if (!w) throw new Error(`no English for "${s}"`); return w; };
/** What to show for a name, and in which letters. */
export const useWords = () => { const on = useContext(HudLook) !== null; return {on, say: (s: string) => (on && /[^\x00-\x7f]/.test(s) ? english(s) : s), face: on ? COND : JP}; };
