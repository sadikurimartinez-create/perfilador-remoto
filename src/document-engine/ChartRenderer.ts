import { ImageManager, ImageDimensions } from "./ImageManager";

export class ChartRenderer {
  /** Publication of reserved count rows; acquisition and analytical decisions remain outside this renderer. */
  static buildDescriptiveBars(chart:import('../utils/institutionalDescriptiveCharts').InstitutionalDescriptiveChart):{svg:string;width:number;height:number}{
    const escape=(s:string)=>s.replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
    if(chart.rows.length<1||chart.rows.some(r=>!Number.isSafeInteger(r.value)||r.value<0))throw Error('CHART_COUNTS_INVALID');
    const executive=chart.visualId.startsWith('executive-chart-');
    if(executive){
      const width=800,height=96+chart.rows.length*50,max=Math.max(1,...chart.rows.map(r=>r.value));
      const rows=chart.rows.map((r,i)=>{const y=52+i*50,label=r.label.length>56?r.label.slice(0,53)+'…':r.label,split=label.length>28?Math.max(1,label.lastIndexOf(' ',28)):label.length;return `<text x="22" y="${y+15}" font-size="20">${escape(label.slice(0,split))}</text>`+(label.length>split?`<text x="22" y="${y+37}" font-size="20">${escape(label.slice(split).trim())}</text>`:'')+`<rect x="310" y="${y}" width="${r.value/max*285}" height="27" fill="#17618a"/><text x="625" y="${y+21}" font-size="20">${escape(r.displayValue)}</text>`;}).join('');
      return {width,height,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/><g font-family="Arial, sans-serif" fill="#142e48"><text x="22" y="25" font-size="20">${escape(chart.unit)}</text>${rows}<text x="22" y="${height-12}" font-size="18">${escape(chart.source.length>90?chart.source.slice(0,87)+'…':chart.source)}</text></g></svg>`};
    }
    const width=800,height=170+chart.rows.length*70,max=Math.max(1,chart.scaleMaximum??0,...chart.rows.map(r=>r.value));
    const rows=chart.rows.map((r,i)=>{const y=105+i*70,label=r.label.length>56?r.label.slice(0,53)+'…':r.label,split=label.length>28?Math.max(1,label.lastIndexOf(' ',28)):label.length;return '<text x="22" y="'+(y+17)+'" font-size="20">'+escape(label.slice(0,split))+'</text>'+(label.length>split?'<text x="22" y="'+(y+39)+'" font-size="20">'+escape(label.slice(split).trim())+'</text>':'')+'<rect x="310" y="'+y+'" width="'+(r.value/max*285)+'" height="27" fill="#17618a"/><text x="625" y="'+(y+21)+'" font-size="20">'+escape(r.displayValue.split(' · ')[0])+'</text>'+ (r.displayValue.includes(' · ')?'<text x="625" y="'+(y+43)+'" font-size="12">'+escape(r.displayValue.split(' · ').slice(1).join(' · '))+'</text>':'');}).join('');
    return {width,height,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="white"/><g font-family="Arial, sans-serif" fill="#142e48"><text x="22" y="35" font-weight="bold" font-size="26">'+escape(chart.title)+'</text><text x="22" y="66" font-size="18">'+escape(chart.unit)+'</text>'+rows+'<text x="22" y="'+(height-24)+'" font-size="16">'+escape(chart.source.length>90?chart.source.slice(0,87)+'…':chart.source)+'</text></g></svg>'};
  }

  static async renderSvgToPng(svgElement: SVGElement, scale = 2): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);
        const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);

        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = svgElement.clientWidth * scale;
          canvas.height = svgElement.clientHeight * scale;

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0);
            const dataUrl = canvas.toDataURL("image/png");
            resolve(dataUrl);
          } else {
            reject(new Error("No se pudo obtener el contexto 2D del Canvas."));
          }
          URL.revokeObjectURL(url);
        };
        img.onerror = () => {
          reject(new Error("Error al cargar la imagen SVG."));
          URL.revokeObjectURL(url);
        };
        img.src = url;
      } catch (err) {
        reject(err);
      }
    });
  }
}
