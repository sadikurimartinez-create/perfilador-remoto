import Image from "next/image";
import Link from "next/link";
import { PLATFORM_EMBLEMS } from "@/lib/platformEmblems";

const modules = [
  { name: "Centro de Mando EIGO", href: "/command", emblem: PLATFORM_EMBLEMS.geoint, description: "Reúne la información operativa y territorial para consultar la situación y dar seguimiento desde una vista común." },
  { name: "Minería y Análisis de la Información", href: "/mineria-analisis", emblem: PLATFORM_EMBLEMS.mineria, description: "Cruza el acervo institucional y los archivos de trabajo para detectar patrones y relaciones, elaborar proyecciones y generar informes, mapas y gráficos." },
  { name: "Inundaciones", href: "/inundaciones", emblem: PLATFORM_EMBLEMS.inundaciones, description: "Permite consultar información territorial sobre inundaciones y visualizar zonas expuestas para apoyar la prevención y la atención." },
  { name: "Pandillas", href: "/pandillas", emblem: PLATFORM_EMBLEMS.pandillas, description: "Organiza información georreferenciada sobre grupos y su presencia territorial para apoyar el análisis y los cruces con otros módulos." },
  { name: "Perfilador", href: "/perfilador", emblem: PLATFORM_EMBLEMS.perfilador, description: "Integra expedientes territoriales con fotografías, mapas y evidencia de campo o gabinete para generar informes institucionales." },
];

export default function HomePage() {
  return (
    <section aria-labelledby="eigo-overview" className="rounded-3xl border border-slate-700/70 bg-slate-900 p-5 sm:p-8">
      <nav aria-label="Emblemas y accesos de los módulos" className="flex flex-wrap justify-center gap-3 sm:gap-5">
        {modules.map(module => (
          <Link key={module.href} href={module.href} aria-label={module.name} className="flex size-24 items-center justify-center rounded-2xl border border-slate-700 bg-slate-800/70 p-3 transition hover:border-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 sm:size-28">
            <Image src={module.emblem.src} alt="" width={88} height={88} className="size-full object-contain" />
          </Link>
        ))}
      </nav>
      <div className="mx-auto mt-7 max-w-3xl text-center">
        <h2 id="eigo-overview" className="text-xl font-semibold text-slate-100 sm:text-2xl">Ecosistema de Inteligencia y Geointeligencia Operativa</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">EIGO reúne herramientas para consultar información institucional, analizar el territorio y documentar hallazgos que apoyen la toma de decisiones en seguridad pública y la atención de riesgos.</p>
      </div>
      <dl className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modules.map(module => (
          <div key={module.href} className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
            <dt className="font-semibold text-slate-100"><Link href={module.href} className="hover:underline">{module.name}</Link></dt>
            <dd className="mt-2 text-sm leading-relaxed text-slate-300">{module.description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
