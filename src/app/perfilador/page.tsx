"use client";

import { ProjectList } from "@/components/ProjectList";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function PerfiladorPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);
  const [profileIncomplete, setProfileIncomplete] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsChecking(false);
      return;
    }

    const u = user as any;
    // Los administradores de sistema (SUPER_ADMIN) no requieren completar campos operativos de analista
    if (u.role === "SUPER_ADMIN") {
      setProfileIncomplete(false);
      setIsChecking(false);
      return;
    }

    const complete = !!(u.nombre && u.apellidoPaterno && u.apellidoMaterno && u.grado && u.id_empleado);
    setProfileIncomplete(!complete);
    setIsChecking(false);
  }, [user]);

  useEffect(() => {
    if (profileIncomplete) {
      router.push("/perfil");
    }
  }, [profileIncomplete, router]);

  if (isChecking || profileIncomplete) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <p className="text-slate-400 text-sm animate-pulse">Verificando acceso al sistema...</p>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-100">Mis Expedientes</h2>
      <ProjectList />
    </section>
  );
}
