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

      <PandillasOrganizationMount />
    </div>
  );
}
