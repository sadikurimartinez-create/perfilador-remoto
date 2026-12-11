import 'server-only';
import {readFileSync} from 'fs';
import path from 'path';
import {GlobalFonts} from '@napi-rs/canvas';
let ready=false;
export function ensureMiningFonts(){if(ready)return;const regular=readFileSync(path.join(process.cwd(),'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'));const bold=readFileSync(path.join(process.cwd(),'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'));if(!GlobalFonts.register(regular,'Arial')||!GlobalFonts.register(bold,'Arial'))throw Error('REPORT_FONT_UNAVAILABLE');ready=true;}
