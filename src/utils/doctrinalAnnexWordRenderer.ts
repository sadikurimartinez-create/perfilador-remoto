import type {Product} from '../types/doctrinalProductPackage';
import {renderWord} from './doctrinalExecutiveWordRenderer';
export function annexWord(p:Product){if(p.kind!=='B')throw Error('BACKING_REQUIRED');return renderWord(p);}
