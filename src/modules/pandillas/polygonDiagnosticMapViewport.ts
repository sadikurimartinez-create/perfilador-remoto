/** Google Static Maps uses 256 px Web Mercator tiles at the requested zoom. */
export function polygonDiagnosticMapViewport(points:number[][]){
 const world=(lng:number,lat:number)=>({x:256*(lng+180)/360,y:256*(.5-Math.log((1+Math.sin(lat*Math.PI/180))/(1-Math.sin(lat*Math.PI/180)))/(4*Math.PI))});
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const p of points){const w=world(p[0],p[1]);left=Math.min(left,w.x);right=Math.max(right,w.x);top=Math.min(top,w.y);bottom=Math.max(bottom,w.y);}
 const cx=(left+right)/2,cy=(top+bottom)/2;
 const zoom=Math.max(0,Math.min(21,Math.floor(Math.log2(Math.min(540/Math.max(1e-10,right-left),350/Math.max(1e-10,bottom-top))))));
 const center={lng:cx/256*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*cy/256)))*180/Math.PI};
 const scale=2**zoom;
 return {center,zoom,x:(lng:number)=>320+(world(lng,center.lat).x-cx)*scale,y:(lat:number)=>240+(world(center.lng,lat).y-cy)*scale};
}
