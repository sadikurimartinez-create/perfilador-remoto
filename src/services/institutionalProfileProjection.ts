import 'server-only';
/** Public institutional profile fields; never spread arbitrary historical JSON. */
const fields = ['nombre','apellidoPaterno','apellidoMaterno','grado','id_empleado','adscripcionAnterior','aniosSspe',
  'bachillerato','licenciatura','licenciaturaCual','maestria','maestriaCual','fotografia','perfilCompleto','perfiladorIniciales','updatedAt'];
export function projectInstitutionalProfile(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const profile=value as Record<string,unknown>;
  const result = Object.fromEntries(fields.filter(key=>Object.hasOwn(profile,key)
    && ['string','number','boolean'].includes(typeof profile[key])).map(key=>[key,profile[key]]));
  if (!String(result.perfiladorIniciales || '').trim()) {
    const legacy = [profile.ppcIniciales,profile.ppcInitials].find(value=>typeof value==='string' && /^[A-ZÑ]{2,5}$/i.test(value.trim()));
    if (typeof legacy === 'string') result.perfiladorIniciales = legacy.trim().toLocaleUpperCase('es-MX');
  }
  return result;
}
