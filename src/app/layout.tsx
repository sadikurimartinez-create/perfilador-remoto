import {PLATFORM_NAME,INSTITUTION_NAME,SECRETARIAT_NAME} from '@/lib/platformIdentity';
import type { Metadata } from "next";
import "./globals.css";
import "./eigo-header.css";
import "./appearance-compat.css";
import { appearanceBootstrap } from "@/lib/appearanceBootstrap";
import {ModuleEmblem} from "@/components/ModuleEmblem";
import { InstitutionalHeader } from "@/components/InstitutionalHeader";
import { ProjectProvider } from "@/context/ProjectContext";
import { AuthProvider } from "@/context/AuthContext";
import { ProfileGuard } from "@/components/ProfileGuard";
import { CursorAnchoredDialogs } from "@/components/CursorAnchoredDialogs";
import {ProcessClock} from '@/components/ProcessClock';
import {PerfiladorDataEpochBoundary} from '@/components/PerfiladorDataEpochBoundary';

export const metadata: Metadata = {
  title: PLATFORM_NAME,
  description:
    PLATFORM_NAME+". "+INSTITUTION_NAME+". "+SECRETARIAT_NAME,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className="dark" data-appearance="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: appearanceBootstrap }} /></head>
      <body className="min-h-screen bg-slate-950 text-slate-100">
        <CursorAnchoredDialogs />
        <ProcessClock />
        <AuthProvider>
          <InstitutionalHeader />
          <ProfileGuard>
            <PerfiladorDataEpochBoundary><ProjectProvider>
              <main className="eigo-main mx-auto flex w-full flex-col gap-6 px-4 py-6 md:py-8">
                <ModuleEmblem />
                {children}
              </main>
            </ProjectProvider></PerfiladorDataEpochBoundary>
          </ProfileGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
