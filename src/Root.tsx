import {Composition} from 'remotion';
import {Briefing} from './Briefing.tsx';
import {Mission} from './mission/Mission.tsx';
import {PACE} from './mission/timeline.ts';
import {ADOPTED, type Campus} from './mission/campus.ts';
import {CHOSEN, type Walk, lengthOf} from './mission/walk.ts';
import {Search} from './search/Search.tsx';
import {OUTRO as SEARCH} from './search/timeline.ts';
import {DURATION, FPS, HEIGHT, OUTRO, WIDTH} from './timeline.ts';

const common = {component: Briefing, width: WIDTH, height: HEIGHT, fps: FPS};
/** The long film is shorter with another way from the station to the campus. */
const screens = (walk: Walk, campus: Campus = ADOPTED) => Math.floor((lengthOf(walk, campus) * FPS) / PACE);
export const Root = () => (
	<>
		<Composition id="Briefing" {...common} durationInFrames={DURATION * FPS} defaultProps={{ssaa: 2, subframes: 12, hud: true, site: 'tsujido' as const}} />
		<Composition id="Campus" {...common} durationInFrames={OUTRO.end * FPS} defaultProps={{ssaa: 2, subframes: 12, hud: true, site: 'campus' as const}} />
		<Composition id="Search" component={Search} width={WIDTH} height={HEIGHT} fps={FPS} durationInFrames={SEARCH.end * FPS} defaultProps={{ssaa: 2, subframes: 12, hud: true}} />
		<Composition id="Mission" component={Mission} width={WIDTH} height={HEIGHT} fps={FPS} durationInFrames={screens(CHOSEN)} calculateMetadata={({props}) => ({durationInFrames: screens((props as {walk?: Walk}).walk ?? CHOSEN, (props as {campus?: Campus}).campus)})} defaultProps={{quality: 'E' as const, ssaa: 2, subframes: 12, hud: true}} />
	</>
);
