'use client';
import React from 'react';
export function PandillasPending({label}:{label:string}){
 return <div className="pandillas-pending" role="status" aria-live="polite">
 <div className="pandillas-pending-label"><span className="pandillas-spinner" aria-hidden="true"/>{label}</div>
 <div className="pandillas-progress" role="progressbar" aria-label={label}><span/></div></div>;
}
