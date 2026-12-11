import eigo from '../../public/logos/eigo.png';
import perfilador from '../../public/logos/perfilador.png';
import pandillas from '../../public/logos/pandillas.png';
import inundaciones from '../../public/logos/inundaciones.png';
import geoint from '../../public/logos/geoint-8x.png';
import mineria from '../../public/logos/mineria.png';
import ceipol from '../../public/logos/logo-ceipol.png';
import ssp from '../../public/logos/logo-ssp.png';

// Static imports give every asset a content hash, so replacing an emblem also
// changes its browser/Next image cache key everywhere it is displayed.
export const PLATFORM_EMBLEMS = {
 eigo:{src:eigo,label:'EIGO'},
 perfilador:{src:perfilador,label:'Perfilador'},
 pandillas:{src:pandillas,label:'Pandillas'},
 inundaciones:{src:inundaciones,label:'Inundaciones'},
 geoint:{src:geoint,label:'GEOINT 8.X'},
 mineria:{src:mineria,label:'Minería'},
} as const;
export const INSTITUTIONAL_EMBLEMS={ceipol,ssp} as const;
const under=(path:string,base:string)=>path===base||path.startsWith(base+'/');
export function emblemForPath(path:string){
 if(under(path,'/mineria-analisis')||under(path,'/incidencia')||under(path,'/admin/incidencia'))return {...PLATFORM_EMBLEMS.mineria,label:'Minería y Análisis de la Información (MAI)'};
 if(under(path,'/command'))return PLATFORM_EMBLEMS.geoint;
 if(under(path,'/pandillas')||under(path,'/admin/pandillas'))return PLATFORM_EMBLEMS.pandillas;
 if(under(path,'/inundaciones'))return PLATFORM_EMBLEMS.inundaciones;
 if(under(path,'/perfilador')||under(path,'/project')||under(path,'/dashboard'))return PLATFORM_EMBLEMS.perfilador;
 return null;
}
