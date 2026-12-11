/** Report tables: absent official variables remain explicit gaps. */
export const POLYGON_CENSUS_INDICATORS=[
 ['POBTOT','Población total','Población'],['POBFEM','Población femenina','Población'],['POBMAS','Población masculina','Población'],
 ['P_0A14_DERIVED','Población de 0 a 14 años (suma de intervalos oficiales)','Población'],
 ['SCINCE2020_POB11','Población de 15 a 29 años','Población'],['SCINCE2020_POB14_POB15','Población de 30 a 59 años (30–49 más 50–59)','Población'],
 ['P_60YMAS','Población de 60 años y más','Población'],['PCON_DISC','Población con discapacidad','Población'],
 ['VIVTOT','Viviendas totales','Vivienda'],['TVIVPAR','Viviendas particulares','Vivienda'],['VIVPAR_HAB','Viviendas particulares habitadas','Vivienda'],
 ['VIVPAR_DES','Viviendas particulares deshabitadas','Vivienda'],
 ['SCINCE2020_VIV14','Viviendas particulares con más de tres ocupantes por cuarto','Vivienda'],
 ['VPH_PISODT','Viviendas con piso diferente de tierra','Vivienda'],['VPH_C_ELEC','Viviendas con energía eléctrica','Vivienda'],
 ['VPH_EXCSA','Viviendas con excusado o sanitario','Vivienda'],['VPH_DRENAJ','Viviendas con drenaje','Vivienda'],
] as const;
export const CHILD_POPULATION_CODES=['P_0A2','P_3A5','P_6A11','P_12A14'] as const;
