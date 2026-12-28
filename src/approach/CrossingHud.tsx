/** HUD of the crossing: everybody checked, nobody found; the record run back, he is found in it and followed. */
import {Callout, HOT, INK, type V2, blinkIn} from '../hud/Hud.tsx';
import {Strips} from '../hud/model.tsx';
import {HEIGHT, WIDTH, easeOut, ramp} from '../timeline.ts';
import {M} from '../mission/timeline.ts';
import {COUNT, SIZE, TALL, checkedAt, himSeen, walkerAt} from './crowd.ts';

type Project = (x: number, y: number, z: number) => V2;
const corners = (x0: number, y0: number, x1: number, y1: number, L: number) => [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].map(([x, y, a, b]) => `M${x} ${y + b * L}V${y}H${x + a * L}`).join('');
/** Every sixth of the crowd is framed as the ring passes. */
const SHOWN = Array.from({length: COUNT}, (_, i) => i).filter((i) => i % 6 === 0);

export const CrossingHud = ({T, project}: {T: number; project: Project}) => {
	if (T < M.past) {
		return (
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
					{SHOWN.map((i) => {
						const age = T - checkedAt[i]; if (age < 0 || age > 0.9) return null;
						const q = walkerAt(i, T), a = project(q.x, TALL - SIZE / 2, q.z), b = project(q.x, TALL + SIZE / 2, q.z), h = a.y - b.y, w = h * 0.5 + 7;
						if (!a.ok || q.on < 0.5 || a.x < 90 || a.x > WIDTH - 90 || b.y < 130 || a.y > 790) return null;
						return <g key={i} opacity={1 - ramp(age, 0.6, 0.9)}><path d={corners(a.x - w, b.y - 7, a.x + w, a.y + 7, 7)} fill="none" stroke={age < 0.25 ? HOT : INK} strokeWidth={1.75} /></g>;
					})}
			</svg>
		);
	}
	const found = T >= M.hit, out = 1 - ramp(T, M.rise - 0.5, M.rise - 0.15);
	const h = himSeen(T), foot = project(h.x, 0, h.z), rise = Math.max(13, foot.y - project(h.x, TALL * 1.25, h.z).y), half = Math.max(3, (foot.y - project(h.x, SIZE * 1.6, h.z).y) / 2), a = {...foot, y: foot.y - rise + half}, b = {...foot, y: foot.y - rise - half}, tight = 3 - 1 * easeOut(ramp(T, M.hit, M.hit + 0.4)), hh = ((a.y - b.y) / 2) * tight, cy = (a.y + b.y) / 2, w = Math.max(16, hh);
	return (
		<>
			{/* the record looks like a record: lines, a frame, a mark */}
			<div style={{position: 'absolute', inset: 0, opacity: out, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0 2px, rgba(0,0,0,0) 2px 5px), radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)'}} />
			{found && a.ok ? (
				<div style={{opacity: blinkIn(T, M.hit + 0.27) * (1 - ramp(T, M.follow + 1, M.follow + 1.4))}}>
					<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}><path d={corners(a.x - w, cy - hh, a.x + w, cy + hh, Math.min(34, w * 0.6))} fill="none" stroke={HOT} strokeWidth={2} /></svg>
					<Strips left={a.x + w + 16} top={cy - hh} lines={[['FOUND IN RECORD', true], ['NAME UNKNOWN', false]]} />
				</div>
			) : null}
			{T >= M.follow ? <Callout t={T} at={M.follow + 0.5} until={M.rise + 0.2} p={project(-4, 4, -92)} dx={170} dy={-120} jp="SHIBUYA STATION" en="ENTERED" hot /> : null}
		</>
	);
};
