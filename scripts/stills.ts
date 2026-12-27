/** node scripts/stills.ts <outDir> <f1,f2,...> [propsJson] : many stills from one bundle and one browser. */
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import path from 'node:path';
const [dir, frames, props = '{}'] = process.argv.slice(2);
const inputProps = JSON.parse(props);
const chromiumOptions = {gl: (process.env.GL ?? 'angle-egl') as 'angle-egl'};
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts')});
const puppeteerInstance = await openBrowser('chrome', {chromiumOptions});
const composition = await selectComposition({serveUrl, id: process.env.COMP ?? 'Briefing', inputProps, puppeteerInstance});
const list = frames.split(',').map(Number);
await Promise.all([0, 1].map(async (w) => {
	for (const frame of list.filter((_, i) => i % 2 === w)) {
		const t = Date.now();
		await renderStill({serveUrl, composition, inputProps, puppeteerInstance, chromiumOptions, frame, timeoutInMilliseconds: 180000,
			imageFormat: 'jpeg', jpegQuality: 92, output: path.join(dir, `f${String(frame).padStart(3, '0')}.jpg`),
			onBrowserLog: (l) => { if (/\[gl\]|rror|WARN/.test(l.text)) console.log(l.text.slice(0, 600)); }});
		console.log(frame, Date.now() - t, 'ms');
	}
}));
await puppeteerInstance.close({silent: true});
