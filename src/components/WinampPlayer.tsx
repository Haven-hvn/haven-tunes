import { useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import type { WinampSkin } from '../lib/winampSkin';
import { usePlayer } from '../state/PlayerContext';
import { searchWebampSkins, fetchWebampSkin, webampScreenshot, type WebampSkinHit } from '../lib/webampSkins';

function fmt(s:number){s=Math.max(0,Math.floor(s));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
function Sprite({url,x,y,w,h,scale,style}:{url?:string;x:number;y:number;w:number;h:number;scale:number;style?:React.CSSProperties}){
  if(!url) return null;
  return <div aria-hidden style={{position:'absolute',left:x,top:y,width:w,height:h,backgroundImage:`url(${url})`,backgroundPosition:`-${x*scale}px -${y*scale}px`,backgroundSize:`${275*scale}px auto`,imageRendering:'pixelated',...style}}/>;
}
export function WinampPlayer({skin,items,onExit,onChangeSkin}:{skin:WinampSkin;items:MediaItem[];onExit:()=>void;onChangeSkin:()=>void}){
  const p=usePlayer(); const sc=skin.scale||1; const S=skin.sprites;
  const [showEq,setShowEq]=useState(true); const [showPl,setShowPl]=useState(true);
  const barsRef=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{ if(!p.isPlaying){const c=barsRef.current; if(c)c.getContext('2d')?.clearRect(0,0,c.width,c.height); return;}
    let raf=0; const c=barsRef.current; if(!c) return; const ctx=c.getContext('2d')!;
    const tick=()=>{ctx.clearRect(0,0,c.width,c.height); for(let i=0;i<24;i++){const h=4+Math.abs(Math.sin(Date.now()/180+i))*44*Math.random(); const g=ctx.createLinearGradient(0,80,0,80-h); g.addColorStop(0,'#00e000');g.addColorStop(.7,'#e0e000');g.addColorStop(1,'#e00000'); ctx.fillStyle=g; ctx.fillRect(i*11,80-h,8,h);} raf=requestAnimationFrame(tick)}; tick(); return ()=>cancelAnimationFrame(raf);
  },[p.isPlaying,showEq]);
  const queued = p.queue.length? p.queue: items;
  const pct=p.duration>0?Math.min(100,p.currentTime/p.duration*100):0;
  const btn=(x:number,label:string,fn:()=>void,w=22)=>(<button key={label} title={label} aria-label={label} onClick={fn} style={{position:'absolute',left:x,top:88,width:w,height:18,opacity:0,cursor:'pointer'}}/>);
  const win=(url:string,label:string,children:React.ReactNode)=>(
    <div style={{position:'relative',width:275,height:116,background:url?`url(${url})`:skin.bgColor,backgroundSize:'275px 116px',imageRendering:'pixelated',boxShadow:'2px 2px 0 #000'}} role="group" aria-label={label}>
      <span style={{position:'absolute',left:8*sc===8?8:8,top:2,color:'#cfc4ff',fontSize:8,fontFamily:'monospace',letterSpacing:1}}>{label}</span>{children}
    </div>);
  return (
    <div className="wa-root">
      <div className="wa-stage">
        {win(S['MAIN.BMP']!,'WINAMP',( <>
          <Sprite url={S['TITLEBAR.BMP']} x={0} y={0} w={275} h={14} scale={sc}/>
          <div style={{position:'absolute',left:8,top:24,width:259,height:34,overflow:'hidden',color:skin.textColor||'#00e000',fontFamily:'monospace'}}>
            <div style={{fontSize:11,whiteSpace:'nowrap',textOverflow:'ellipsis',overflow:'hidden'}}>{p.currentItem?`${p.currentItem.artist} - ${p.currentItem.title}`:'HAVEN TUNES'}</div>
            <div style={{display:'flex',justifyContent:'space-between',fontSize:10}}><span>{p.loadStatus||(p.isPlaying?'TRACKING':'STOPPED')}{p.shuffle?' SHUF':''}{p.repeat!=='off'?` REP:${p.repeat.toUpperCase()}`:''}</span><span>{fmt(p.currentTime)} / {fmt(p.duration)}</span></div>
          </div>
          <div style={{position:'absolute',left:16,top:66,width:243,height:12,cursor:'pointer'}} onClick={(e)=>{const r=e.currentTarget.getBoundingClientRect();p.seek(((e.clientX-r.left)/r.width)*(p.duration||1));}} title="Seek">
            <div style={{height:4,marginTop:4,background:'#000'}}><div style={{width:`${pct}%`,height:'100%',background:skin.textColor||'#00e000'}}/></div>
          </div>
          {btn(16,'Previous',p.prev)} {btn(39,'Play / Pause',p.togglePlay)} {btn(61,'Pause',p.togglePlay)} {btn(84,'Stop',p.togglePlay)} {btn(106,'Next',p.next)}
          <input type="range" min={0} max={1} step={0.02} value={p.volume} onChange={e=>p.setVolume(Number(e.target.value))} aria-label="Volume" style={{position:'absolute',left:160,top:88,width:80,accentColor:'#8f7fd0'}}/>
          <button onClick={()=>setShowEq(s=>!s)} title="Toggle EQ" style={{position:'absolute',left:245,top:88,width:22,height:18,opacity:.85,fontSize:8}}>EQ</button>
          <button onClick={()=>setShowPl(s=>!s)} title="Toggle playlist" style={{position:'absolute',left:245,top:66,width:22,height:18,opacity:.85,fontSize:8}}>PL</button>
        </>))}
        {showEq && win(S['EQMAIN.BMP']||S['MAIN.BMP']!,'EQUALIZER',<canvas ref={barsRef} width={264} height={84} style={{position:'absolute',left:6,top:28,width:264,height:84}}/>)}
        {showPl && win(S['PLEDIT.BMP']||S['MAIN.BMP']!,'PLAYLIST EDITOR',(
          <div style={{position:'absolute',left:8,top:18,width:259,height:88,overflowY:'auto',background:skin.bgColor||'#000',color:skin.textColor||'#00e000',fontFamily:'monospace',fontSize:10}}>
            {queued.length===0?<div style={{padding:6}}>No tracks — double-click a song in the library.</div>:queued.map((it,i)=>(
              <div key={it.id} onDoubleClick={()=>void p.playItem(it,queued)} style={{padding:'1px 4px',cursor:'pointer',background:p.currentItem?.id===it.id?'#2140a0':'transparent',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{i+1}. {it.artist} - {it.title} <span style={{float:'right'}}>{it.durationSec?fmt(it.durationSec):''}</span></div>))}
          </div>))}
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button className="w2k-btn" onClick={onChangeSkin}>🎨 Change skin…</button>
          <button className="w2k-btn" onClick={p.cycleRepeat} aria-pressed={p.repeat!=='off'}>Repeat: {p.repeat.toUpperCase()}</button>
          <button className="w2k-btn" onClick={p.toggleShuffle} aria-pressed={p.shuffle}>{p.shuffle?'✓ ':''}Shuffle</button>
          <button className="w2k-btn" onClick={onExit}>Exit Winamp mode</button>
          <span style={{alignSelf:'center',fontSize:11}}>{skin.name}</span>
        </div>
      </div>
    </div>);
}
export function SkinPicker({open,onClose,candidates,activeId,onPick,onRefresh,loading,onPickParsed}:{open:boolean;onClose:()=>void;candidates:{item:MediaItem;label:string}[];activeId:string|null;onPick:(c:{item:MediaItem;label:string}|'builtin')=>void|Promise<void>;onRefresh:()=>void;loading:string|null;onPickParsed:(s:WinampSkin)=>void}){
  const [museumQ,setMuseumQ]=useState(''); const [museumHits,setMuseumHits]=useState<import('../lib/webampSkins').WebampSkinHit[]>([]);
  const [museumState,setMuseumState]=useState<'idle'|'loading'|'error'>('idle'); const [museumLoading,setMuseumLoading]=useState<string|null>(null);
  const [showNsfw,setShowNsfw]=useState(false);
  useEffect(()=>{ if(!open) return; let live=true; setMuseumState('loading');
    searchWebampSkins(museumQ).then(h=>{if(live){setMuseumHits(h);setMuseumState('idle')}}).catch(()=>{if(live)setMuseumState('error')});
    return ()=>{live=false}; },[open,museumQ]);
  const visibleHits=museumHits.filter(h=>showNsfw||!h.nsfw);
  if(!open) return null;
  return (<div className="wa-modal-back" onClick={onClose}><div className="wa-modal" role="dialog" aria-modal="true" aria-label="Choose a Winamp skin" onClick={e=>e.stopPropagation()}>
    <div className="wa-modal-head"><strong>Skin Browser — pick a .wsz</strong><button className="w2k-btn w2k-btn-xs" onClick={onClose}>✕</button></div>
    <p className="wa-modal-sub">Skins shared to Haven show up here automatically — just pick one, no upload needed.</p>
    <div className="wa-skin-grid">
      <button className={`wa-skin-card ${activeId==='builtin:classic'?'active':''}`} onClick={()=>void onPick('builtin')}>
        <span className="wa-skin-preview builtin"/><strong>Haven Classic</strong><small>Built-in · works offline</small>
      </button>
      {candidates.map(c=>(<button key={c.item.id} className={`wa-skin-card ${activeId===c.item.id?'active':''}`} onClick={()=>void onPick(c)} disabled={!!loading}>
        <span className="wa-skin-preview"><span style={{fontSize:28}}>🎛️</span></span><strong>{c.label}</strong>
        <small>{c.item.artist} · {c.item.sizeBytes?`${(c.item.sizeBytes/1024).toFixed(0)} KB`:''}{c.item.encrypted?' · locked file':''}</small>
        {loading===c.item.id&&<small>Downloading skin…</small>}
      </button>))}
    </div>
    {candidates.length===0&&<p className="wa-modal-sub">No .wsz skins in the shared library yet — the built-in classic skin is ready above. Share a .wsz file to this desktop and it will appear here.</p>}
    <div className="wa-modal-head" style={{marginTop:12}}><strong>🏛️ Winamp Skin Museum</strong><label style={{fontSize:11}}><input type="checkbox" checked={showNsfw} onChange={e=>setShowNsfw(e.target.checked)}/> show NSFW</label></div>
    <div style={{display:'flex',gap:6,margin:'6px 0'}}>
      <input className="w2k-input" style={{flex:1}} placeholder="Search 100k skins… (e.g. Garfield, Deus Ex)" value={museumQ} onChange={e=>setMuseumQ(e.target.value)} aria-label="Search Skin Museum"/>
      <span className="w2k-btn" aria-hidden>{museumState==='loading'?'Searching…':museumState==='error'?'⚠ search failed':`${visibleHits.length} skins`}</span>
    </div>
    <div className="wa-skin-grid">
      {visibleHits.map(h=>(<button key={h.md5} className={`wa-skin-card ${activeId===`webamp:${h.md5}`?'active':''}`} disabled={!!museumLoading}
        onClick={async()=>{setMuseumLoading(h.md5); try{onPickParsed(await fetchWebampSkin(h))}catch(e){window.alert(e instanceof Error?e.message:'Could not load that skin.')} finally{setMuseumLoading(null)}}}>
        <img className="wa-skin-preview" src={webampScreenshot(h.md5)} alt="" loading="lazy" onError={(e)=>{(e.currentTarget as HTMLImageElement).style.visibility='hidden'}}/>
        <strong>{h.fileName.replace(/\.(wsz|zip)$/i,'')}</strong>
        <small>{museumLoading===h.md5?'Downloading .wsz…':h.nsfw?'NSFW · ':''}{h.likes!=null?`♥ ${h.likes.toLocaleString()} · `:''}skins.webamp.org</small>
      </button>))}
    </div>
    {museumState==='idle'&&visibleHits.length===0&&<p className="wa-modal-sub">No museum skins match “{museumQ}”.</p>}
    <div className="wa-modal-foot"><button className="w2k-btn" onClick={onRefresh}>↻ Look again</button><button className="w2k-btn" onClick={onClose}>Cancel</button></div>
  </div></div>);
}
