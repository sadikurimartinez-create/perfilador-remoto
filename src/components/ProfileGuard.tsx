"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export function ProfileGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  
  const [isProfileComplete, setIsProfileComplete] = useState<boolean | null>(null);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        setIsProfileComplete(null);
        return;
      }

      const u = user as any;
      // Los administradores de sistema (SUPER_ADMIN) no requieren completar campos operativos de analista
      if (u.role === "SUPER_ADMIN") {
        setIsProfileComplete(true);
        return;
      }

      // Verificar campos obligatorios del expediente de analista en PostgreSQL/Firestore
      const complete = !!(u.nombre && u.apellidoPaterno && u.apellidoMaterno && u.grado && u.id_empleado);
      setIsProfileComplete(complete);
    }
  }, [user, loading]);

  useEffect(() => {
    if (pathname!=="/login" && isProfileComplete === false && !pathname.startsWith("/perfil")) {
      router.push("/perfil");
    }
  }, [isProfileComplete, pathname, router]);

  // Keep the login form mounted during submission/session checks, preserving
  // the user's fields and the server error. Protected pages still wait below.
  if(pathname==='/login')return <>{children}</>;
  if (loading || (user && isProfileComplete === null) || (isProfileComplete === false && !pathname.startsWith("/perfil"))) {
    return (
      <div className="flex items-center justify-center min-h-screen text-sky-400 font-bold bg-slate-950">
        Verificando credenciales operativas...
      </div>
    );
  }

  return <>{children}</>;
}