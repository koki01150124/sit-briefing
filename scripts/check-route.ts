/** Clearance of the ground route from every building footprint. node scripts/check-route.ts */
import {readFileSync} from 'node:fs';
import {LENGTH, along, mark} from '../src/search/route.ts';
const d = JSON.parse(readFileSync('public/data/campus.json', 'utf8')) as {buildings: {p: number[]; h: number}[]};
const bad: string[] = []; let min = 1e9, at = '';
for (let s = 0; s < mark('court') - 4; s += 0.5) {
	const [x, z] = along(s); let best = 1e9, hit = false;
	for (const b of d.buildings) {
		if (Math.abs(b.p[0] - x) > 130 || Math.abs(b.p[1] - z) > 130) continue;
		let ins = false;
		for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2) {
			const [ax, az, bx, bz] = [b.p[j], b.p[j + 1], b.p[i], b.p[i + 1]], L = (bx - ax) ** 2 + (bz - az) ** 2 || 1, k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L));
			best = Math.min(best, Math.hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z));
			if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) ins = !ins;
		}
		hit ||= ins;
	}
	if (best < min) { min = best; at = `${x.toFixed(0)},${z.toFixed(0)}`; }
	if (hit || best < 1.6) bad.push(`${s.toFixed(0)}m ${x.toFixed(1)},${z.toFixed(1)} ${hit ? 'INSIDE' : best.toFixed(1)}`);
}
console.log('route', LENGTH.toFixed(0), 'm; closest', min.toFixed(2), 'm at', at, '; problems', bad.length, bad.filter((_, i) => i % 6 === 0).slice(0, 20).join(' | '));
for (const n of ['launch', 'merge', 'gate', 'A', '4', '5', '9', '1', 'court', 'wall', 'glass', 'door', 'seat']) console.log(n, mark(n).toFixed(1));
