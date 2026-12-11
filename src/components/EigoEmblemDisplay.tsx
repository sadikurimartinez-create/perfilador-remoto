import Image from 'next/image';
import { PLATFORM_EMBLEMS } from '@/lib/platformEmblems';

export function EigoEmblemDisplay() {
  const mineria = PLATFORM_EMBLEMS.mineria;

  return (
    <div role="group" aria-label="EIGO y sus módulos">
      <div className="eigo-emblem-display">
        <Image className="eigo-login-emblem" src={PLATFORM_EMBLEMS.eigo.src} alt="Emblema de EIGO" width={270} height={270} priority />
        {(['perfilador', 'pandillas', 'inundaciones', 'geoint'] as const).map(key => (
          <figure className={`eigo-orbit-emblem eigo-orbit-${key}`} key={key}>
            <Image src={PLATFORM_EMBLEMS[key].src} alt={`Emblema de ${PLATFORM_EMBLEMS[key].label}`} width={116} height={116} />
            <figcaption>{PLATFORM_EMBLEMS[key].label}</figcaption>
          </figure>
        ))}
      </div>
      <figure className="mx-auto w-24 text-center">
        <Image
          className="mx-auto"
          src={mineria.src}
          alt="Emblema de Minería"
          width={72}
          height={71}
        />
        <figcaption className="text-xs font-semibold text-[var(--appearance-muted)]">{mineria.label}</figcaption>
      </figure>
    </div>
  );
}
