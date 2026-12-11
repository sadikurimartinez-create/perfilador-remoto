'use strict';
// Compatibility bridge for existing Tailwind surfaces. No image, canvas or map filters.
const fs=require('fs'),path=require('path'),colors=require('tailwindcss/colors');
const root=path.resolve(__dirname,'..'),tokens=new Set();
const pattern=/(?:[a-z][\w-]*:)*(?:bg|text|border|from|via|to|divide|ring|placeholder)-(?:slate|gray|zinc|neutral|stone|sky|blue|red|amber|yellow|green|emerald|orange|cyan|violet|purple|indigo|rose|teal|lime|fuchsia|white|black)(?:-\d{2,3})?(?:\/\d{1,3})?|(?:hover:)?bg-\[#[a-fA-F0-9]{3,8}\](?:\/\d{1,3})?/g;
function walk(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const full=path.join(dir,item.name);if(item.isDirectory())walk(full);else if(/\.(tsx|css)$/.test(item.name)&&!item.name.endsWith('appearance-compat.css')){for(const token of fs.readFileSync(full,'utf8').match(pattern)||[])tokens.add(token);}}}walk(path.join(root,'src'));
const neutral=new Set(['slate','gray','zinc','neutral','stone']);
const escape=s=>s.replace(/[^a-zA-Z0-9_-]/g,c=>'\\'+c);
const rgb=hex=>{hex=hex.slice(1);if(hex.length===3)hex=[...hex].map(c=>c+c).join('');return hex.length===6?[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)):null;};
const color=(hex,alpha)=>{const channels=rgb(hex);return channels?`rgb(${channels.join(' ')} / ${alpha})`:hex;};
const onColor=hex=>{const channels=rgb(hex);if(!channels)return '#ffffff';const linear=channels.map(n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);});return 1.05/(linear[0]*.2126+linear[1]*.7152+linear[2]*.0722+.05)>=4.5?'#ffffff':'#0f172a';};
function surface(palette,shade){if(neutral.has(palette)){if(shade>=900)return shade===950?'#f3f6fb':'#ffffff';if(shade>=800)return colors.slate[100];if(shade>=700)return colors.slate[200];if(shade>=600)return colors.slate[300];}else if(shade>=700)return colors[palette]?.[50];return colors[palette]?.[shade];}
const rules=[];
for(const token of [...tokens].sort()){
 const parts=token.split(':'),base=parts.pop();if(parts.some(p=>['dark','before','backdrop','selection','checked','file'].includes(p)))continue;
 const match=base.match(/^(bg|text|border|from|via|to|divide|ring|placeholder)-(slate|gray|zinc|neutral|stone|sky|blue|red|amber|yellow|green|emerald|orange|cyan|violet|purple|indigo|rose|teal|lime|fuchsia|white|black)(?:-(\d+))?(?:\/(\d+))?$/),hex=base.match(/^bg-\[(#[a-fA-F0-9]{3,8})\](?:\/(\d+))?$/);
 let declarations='';
 if(hex){const original=hex[1],channels=rgb(original);if(!channels)continue;const isDarkNeutral=Math.max(...channels)-Math.min(...channels)<45&&Math.max(...channels)<90;declarations=`--ui-on-surface:${isDarkNeutral?'#0f172a':onColor(original)};${isDarkNeutral?'background-color:'+color('#f1f5f9',Number(hex[2]??100)/100)+';':''}`;}
 else if(match){const [,kind,palette,level,opacity]=match,shade=Number(level),alpha=Number(opacity??100)/100,original=colors[palette]?.[shade]||(palette==='white'?'#ffffff':palette==='black'?'#000000':null);if(!original)continue;let next=original;
  if(kind==='bg'){
   next=palette==='black'?'#f1f5f9':palette==='white'?original:surface(palette,shade)||original;
   declarations=`background-color:${color(next,alpha)};--ui-on-surface:${onColor(next)};`;
  }else if(kind==='text'||kind==='placeholder'){
   if(palette==='white')next='var(--ui-on-surface, #0f172a)';
   else if(neutral.has(palette))next=colors.slate[({50:900,100:900,200:800,300:700,400:600,500:600,600:700})[shade]||shade]||original;
   else if(palette!=='black'&&shade<=500)next=colors[palette][700];
   declarations=`color:${next.startsWith('var(')?next:color(next,alpha)};`;
  }else if(kind==='border'||kind==='divide'||kind==='ring'){
   next=neutral.has(palette)?colors.slate[shade>=700?300:400]:palette==='white'?colors.slate[400]:colors[palette]?.[shade<=500?600:shade]||original;
   declarations=`${kind==='ring'?'--tw-ring-color':'border-color'}:${color(next,alpha)};`;
  }else{
   next=palette==='black'?'#e2e8f0':!neutral.has(palette)&&palette!=='white'&&shade<=600?colors[palette]?.[700]||original:surface(palette,shade)||original;const value=color(next,alpha);
   declarations=kind==='from'?`--ui-on-surface:${onColor(next)};--tw-gradient-from:${value} var(--tw-gradient-from-position);--tw-gradient-to:${color(next,0)} var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to);`:kind==='via'?`--tw-gradient-to:${color(next,0)} var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from),${value} var(--tw-gradient-via-position),var(--tw-gradient-to);`:`--tw-gradient-to:${value} var(--tw-gradient-to-position);`;
  }
 }else continue;
 let selector='.'+escape(token),prefix='';let supported=true;
 for(const variant of parts){if(variant==='group-hover')prefix='.group:hover ';else if(['hover','focus','focus-visible','disabled'].includes(variant))selector+=':'+variant;else if(variant==='placeholder')selector+='::placeholder';else supported=false;}
 if(!supported)continue;
 if(match?.[1]==='placeholder'&&!selector.includes('::placeholder'))selector+='::placeholder';
 if(match?.[1]==='divide')selector+=' > :not([hidden]) ~ :not([hidden])';
 const fixed=':not(:where(.gm-style *, .leaflet-container *, .recharts-wrapper *, svg *, [data-appearance-fixed], [data-appearance-fixed] *))';
 // Keep pseudo-elements at the end of a selector.
 const [rawElement,pseudo]=selector.split('::');const element=rawElement+(match?.[1]==='bg'&&match?.[2]==='black'?':not(.fixed,.absolute,img,video,canvas)':'');
 rules.push(`:root[data-appearance="light"] ${prefix}${element}${fixed}${pseudo?'::'+pseudo:''}{${declarations}}`);
}
const css='/* Generated by scripts/generate-appearance-compat.cjs. Screen UI only; preserve print, maps and media. */\n@media screen {\n'+rules.join('\n')+'\n}\n';
const target=path.join(root,'src/app/appearance-compat.css');if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==css)fs.writeFileSync(target,css);
console.log(JSON.stringify({status:'APPEARANCE_COMPAT_GENERATED',rules:rules.length}));
