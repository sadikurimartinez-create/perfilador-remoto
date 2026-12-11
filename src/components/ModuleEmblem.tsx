"use client";
import Image from 'next/image';
import {usePathname} from 'next/navigation';
import {useAuth} from '@/context/AuthContext';
import {emblemForPath} from '@/lib/platformEmblems';
export function ModuleEmblem(){
 const path=usePathname(),{user}=useAuth(),emblem=emblemForPath(path);
 if(!user||!emblem)return null;
 return <div className="eigo-module-identity"><Image src={emblem.src} alt={'Emblema de '+emblem.label} width={94} height={94}/><span>{emblem.label}</span></div>;
}
