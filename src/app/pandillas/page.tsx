"use client";

import React, {useCallback,useEffect,useRef,useState} from 'react';
import { PandillasOrganizationMount } from "@/modules/pandillas/components/PandillasOrganizationMount";
import {PandillasWhatsappReviewPanel} from '@/modules/pandillas/components/PandillasWhatsappReviewPanel';
import Link from "next/link";
import {useOrganizationIsolatedMount} from '@/modules/pandillas/organizationLayoutIsolatedUiContext';
import {PandillasWhatsappNavigationProvider,type WaReviewNavigation,type OpenWaReview} from '@/modules/pandillas/whatsappReviewNavigation';

export default function PandillasPage() {
  const isolated=useOrganizationIsolatedMount();
  const [reviewOpen,setReviewOpen]=useState(false),[reviewLoaded,setReviewLoaded]=useState(false);
  const reviewButton=useRef<HTMLButtonElement>(null);
  const reviewRegion=useRef<HTMLDivElement>(null),returnFocus=useRef<HTMLElement|null>(null),requestId=useRef(0);
  const [navigation,setNavigation]=useState<WaReviewNavigation>();
  const openReview=useCallback<OpenWaReview>((destination,trigger)=>{returnFocus.current=trigger;setNavigation({...destination,requestId:++requestId.current});setReviewLoaded(true);setReviewOpen(true);},[]);
  const closeReview=useCallback(()=>{setReviewOpen(false);requestAnimationFrame(()=>{const trigger=returnFocus.current?.isConnected?returnFocus.current:reviewButton.current;trigger?.focus();});},[]);
  useEffect(()=>{if(reviewOpen){reviewRegion.current?.scrollIntoView({block:'start'});reviewRegion.current?.focus({preventScroll:true});}},[reviewOpen,navigation?.requestId]);
  if(isolated)return <PandillasOrganizationMount {...isolated} />;
  return (
    <PandillasWhatsappNavigationProvider value={openReview}><div className="w-full space-y-4">
      <header className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-300 flex items-center gap-1.5 transition-colors">
            ← Volver al Lobby de Expedientes
          </Link>
        </p>
      </header>
      <section className="rounded-xl border border-sky-300 bg-sky-50 p-4 text-slate-900 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-100">
        <button ref={reviewButton} type="button" aria-expanded={reviewOpen} aria-controls="pandillas-whatsapp-review" onClick={()=>{if(reviewOpen){closeReview();return;}returnFocus.current=reviewButton.current;setReviewLoaded(true);setReviewOpen(true);}} className="font-bold text-sky-800 underline dark:text-sky-300">Hallazgos de WhatsApp · Pandillas</button>
        <p className="mt-1 text-sm">Barrido diario a las 5:00 a.m. Revisa propuestas sobre pandillas, integrantes y eventos; decide qué incorporar sin modificar automáticamente las fichas.</p>
        <div id="pandillas-whatsapp-review" ref={reviewRegion} tabIndex={-1} hidden={!reviewOpen}>
          {reviewLoaded&&<PandillasWhatsappReviewPanel active={reviewOpen} navigation={navigation} onClose={closeReview}/>}
        </div>
      </section>
      <PandillasOrganizationMount />
    </div></PandillasWhatsappNavigationProvider>
  );
}
