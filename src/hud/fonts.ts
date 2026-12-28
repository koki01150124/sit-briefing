import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/source-serif-4/latin-500.css';
import '@fontsource/ibm-plex-sans-jp/japanese-500.css';

export const MONO = '"IBM Plex Mono", monospace';
export const COND = '"Barlow Condensed", sans-serif';
export const JP = '"IBM Plex Sans JP", "Barlow Condensed", sans-serif';
const JP_TEXT = '辻堂駅テラスモール湘南東海道本線国土交通省都市モデルを加工して作成工科大学本館号海岸';
export const loadFonts = async () => {
	const got = await Promise.all([
		document.fonts.load(`500 20px "IBM Plex Sans JP"`, JP_TEXT),
		...['500', '600'].map((w) => document.fonts.load(`${w} 20px "Barlow Condensed"`)),
		...['400', '500'].map((w) => document.fonts.load(`${w} 20px "IBM Plex Mono"`)),
		...['400', '500'].map((w) => document.fonts.load(`${w} 20px "Inter"`)), document.fonts.load('500 20px "Source Serif 4"'), // the laptop screen
	]);
	if (got.some((g) => g.length === 0)) throw new Error('HUD font missing');
};
