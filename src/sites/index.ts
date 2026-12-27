import {campus} from './campus.ts';
import {tsujido} from './tsujido.ts';
export const SITES = {tsujido, campus};
export type SiteId = keyof typeof SITES;
