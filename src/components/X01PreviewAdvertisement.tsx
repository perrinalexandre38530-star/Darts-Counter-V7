import React from 'react';
import winmauLogo from '../assets/darts-brands/winmau.svg';
import targetLogo from '../assets/darts-brands/target.svg';
import type {PreviewCampaign} from '../lib/x01PreviewCampaigns';
import {campaignMetricKey,recordCampaignMetric} from '../lib/x01CampaignMetrics';
export function X01PreviewAdvertisement({campaign,fr,track=false}:{campaign:PreviewCampaign;fr:boolean;track?:boolean}) {
 const anchor=React.useRef<HTMLAnchorElement>(null);
 const counted=React.useRef(false);
 const metricKey=campaignMetricKey(campaign);
 React.useEffect(()=>{counted.current=false;},[metricKey,track]);
 React.useEffect(()=>{
  if(!track||!anchor.current||typeof IntersectionObserver==='undefined')return;
  let visible=false;let timer:number|undefined;
  const cancel=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;};
  const update=()=>{cancel();if(visible&&!document.hidden&&!counted.current)timer=window.setTimeout(()=>{if(visible&&!document.hidden&&!counted.current)counted.current=recordCampaignMetric(campaign,'impressions');},1000);};
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>=0.5);update();},{threshold:[0,0.5]});
  observer.observe(anchor.current);document.addEventListener('visibilitychange',update);
  return ()=>{cancel();observer.disconnect();document.removeEventListener('visibilitychange',update);};
 },[metricKey,track]);
 const [failed,setFailed]=React.useState(false);
 React.useEffect(()=>setFailed(false),[campaign.id,campaign.image]);
 const localLogo=campaign.brand.toUpperCase()==='WINMAU'?winmauLogo:campaign.brand.toUpperCase()==='TARGET DARTS'?targetLogo:undefined;
 const label=campaign.sponsored?(fr?'Publicité':'Advertisement'):(fr?'Découverte · non sponsorisée':'Discovery · not sponsored');
 return <a ref={anchor} onClick={()=>{if(track&&!document.hidden)recordCampaignMetric(campaign,'clicks');}} href={campaign.href} target="_blank" rel="noopener noreferrer" aria-label={`${label} : ${campaign.brand}`} style={{position:'relative',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',width:'100%',height:'100%',minHeight:0,overflow:'hidden',textDecoration:'none',color:campaign.color,background:`radial-gradient(ellipse at center, ${campaign.color}25, #090d14 75%)`,borderRadius:8}}>
 {campaign.image&&!failed?<img src={/^(https:|data:)/i.test(campaign.image)?campaign.image:`${import.meta.env.BASE_URL}${campaign.image}`} onError={()=>setFailed(true)} alt={campaign.brand} style={{width:'100%',height:'100%',minHeight:0,objectFit:'contain'}}/>:<><div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',width:'100%',height:'100%',padding:'16px 8px 5px',boxSizing:'border-box',gap:2,minHeight:0}}>{localLogo?<img src={localLogo} alt={campaign.brand} style={{width:'100%',maxWidth:'100%',height:'0',flex:'1 1 0',minHeight:0,objectFit:'contain'}}/>:<strong style={{fontSize:'clamp(16px, 3.2vw, 42px)',lineHeight:1.1,textAlign:'center'}}>{campaign.brand}</strong>}<span style={{flex:'0 0 auto',fontSize:'clamp(8px, 5cqh, 13px)',color:'#e4e8ef',textAlign:'center'}}>{campaign.description[fr?'fr':'en']} ↗</span></div></>}
 <span style={{position:'absolute',top:3,right:5,fontSize:9,color:'#fff',background:'#000b',padding:'2px 4px',borderRadius:3}}>{label}</span>
 </a>;
}
