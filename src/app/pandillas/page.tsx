"use client";

import { PandillasOrganizationMount } from "@/modules/pandillas/components/PandillasOrganizationMount";
import Link from "next/link";
import {useOrganizationIsolatedMount} from '@/modules/pandillas/organizationLayoutIsolatedUiContext';

export default function PandillasPage() {
  const isolated=useOrganizationIsolatedMount();
  if(isolated)return <PandillasOrganizationMount {...isolated} />;
  return (
    <div className="w-full space-y-4">
      <header className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-300 flex items-center gap-1.5 transition-colors">
            ← Volver al Lobby de Expedientes
          </Link>
        </p>
      </header>
      <section className="rounded-xl border border-sky-300 bg-sky-50 p-4 text-slate-900 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-100">
        <Link href="/pandillas/whatsapp" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-800 underline dark:text-sky-300">Hallazgos de WhatsApp · Pandillas</Link>
        <p className="mt-1 text-sm">Barrido diario a las 5:00 a.m. Revisa propuestas sobre pandillas, integrantes y eventos; decide qué incorporar sin modificar automáticamente las fichas.</p>
      </section>
      <PandillasOrganizationMount />
    </div>
  );
}
