"use client";

import React, {useRef, useState} from 'react';
import { PandillasOrganizationMount } from "@/modules/pandillas/components/PandillasOrganizationMount";
import {PandillasWhatsappReviewPanel} from '@/modules/pandillas/components/PandillasWhatsappReviewPanel';
import Link from "next/link";
import {useOrganizationIsolatedMount} from '@/modules/pandillas/organizationLayoutIsolatedUiContext';

export default function PandillasPage() {
  const isolated=useOrganizationIsolatedMount();
  const [reviewOpen,setReviewOpen]=useState(false),[reviewLoaded,setReviewLoaded]=useState(false);
  const reviewButton=useRef<HTMLButtonElement>(null);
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
        <button ref={reviewButton} type="button" aria-expanded={reviewOpen} aria-controls="pandillas-whatsapp-review" onClick={()=>{setReviewLoaded(true);setReviewOpen(!reviewOpen);}} className="font-bold text-sky-800 underline dark:text-sky-300">Hallazgos de WhatsApp · Pandillas</button>
        <p className="mt-1 text-sm">Barrido diario a las 5:00 a.m. Revisa propuestas sobre pandillas, integrantes y eventos; decide qué incorporar sin modificar automáticamente las fichas.</p>
        <div id="pandillas-whatsapp-review" hidden={!reviewOpen}>
          {reviewLoaded&&<PandillasWhatsappReviewPanel active={reviewOpen} onClose={()=>{setReviewOpen(false);reviewButton.current?.focus({preventScroll:true});}}/>}
        </div>
      </section>
      <PandillasOrganizationMount />
    </div>
  );
}
