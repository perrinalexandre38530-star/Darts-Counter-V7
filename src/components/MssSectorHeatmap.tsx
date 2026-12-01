import React from "react";

// Shared physical hit-frequency map (X01 and Cricket).
export default function SectorHeatmap({segments,bull,dbull}:{segments:number[][];bull:number;dbull:number}) {
  const order=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  const max=Math.max(1,bull,dbull,...segments.flat());
  const point=(r:number,a:number)=>[120+r*Math.cos(a),120+r*Math.sin(a)];
  const arc=(r1:number,r2:number,a:number,b:number)=>{const p=point(r2,a),q=point(r2,b),u=point(r1,b),v=point(r1,a);return `M${p.join(',')} A${r2},${r2} 0 0 1 ${q.join(',')} L${u.join(',')} A${r1},${r1} 0 0 0 ${v.join(',')} Z`;};
  const color=(n:number)=>n?`rgba(246,194,86,${.20+.80*n/max})`:'#20252d';
  return <svg className="xfs-heatmap" viewBox="0 0 240 240" role="img" aria-label="S / D / T · BULL25 / BULL50">
    {order.map((n,i)=>{const a=-Math.PI/2+(i-.5)*Math.PI/10,b=a+Math.PI/10;const label=point(110,(a+b)/2);return <g key={n}>{[[9,54,0],[54,61,2],[61,94,0],[94,101,1]].map(([r1,r2,m],j)=><path key={j} d={arc(r1,r2,a,b)} fill={color(segments[n-1][m])} stroke="#080b10" strokeWidth=".7"><title>{['S','D','T'][m]}{n}: {segments[n-1][m]}</title></path>)}<text x={label[0]} y={label[1]+3} textAnchor="middle" fill="#eef0f4" fontSize="10" fontWeight="700">{n}</text></g>;})}
    <circle cx="120" cy="120" r="9" fill={color(bull)} stroke="#080b10"><title>BULL25: {bull}</title></circle><circle cx="120" cy="120" r="4" fill={color(dbull)} stroke="#080b10"><title>BULL50: {dbull}</title></circle>
  </svg>;
}
