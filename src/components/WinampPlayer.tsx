import { useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import type { WinampSkin } from '../lib/winampSkin';
import { usePlayer } from '../state/PlayerContext';
import { parseWsz } from '../lib/winampSkin';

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
  const btn=(x:number,label:string,fn:()=>void,w=22,keys?:string)=>(<button key={label} className="wa-transport-btn" title={label} aria-label={label} aria-keyshortcuts={keys} onClick={fn} style={{position:'absolute',left:x,top:88,width:w,height:18,opacity:0,cursor:'pointer'}}/>);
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
            <div style={{fontSize:11,whiteSpace:'nowrap',textOverflow:'ellipsis',overflow:'hidden'}}>{p.currentItem?`${p.currentItem.artist} - ${p.currentItem.title}`:'MUSIC & VIDEO'}</div>
            <div style={{display:'flex',justifyContent:'space-between',fontSize:10}}><span>{p.loadStatus||(p.isPlaying?'TRACKING':'STOPPED')}{p.shuffle?' SHUF':''}{p.repeat!=='off'?` REP:${p.repeat.toUpperCase()}`:''}</span><span>{fmt(p.currentTime)} / {fmt(p.duration)}</span></div>
          </div>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(p.duration || 0)}
            aria-valuenow={Math.round(p.currentTime)}
            aria-valuetext={`${fmt(p.currentTime)} of ${fmt(p.duration)}`}
            style={{position:'absolute',left:16,top:66,width:243,height:12,cursor:'pointer'}}
            onClick={(e)=>{const r=e.currentTarget.getBoundingClientRect();p.seek(((e.clientX-r.left)/r.width)*(p.duration||1));}}
            onKeyDown={(e)=>{
              const step = e.shiftKey ? 30 : 5;
              if (e.key === 'ArrowRight') { e.preventDefault(); p.seek(Math.min(p.duration || 0, p.currentTime + step)); }
              else if (e.key === 'ArrowLeft') { e.preventDefault(); p.seek(Math.max(0, p.currentTime - step)); }
              else if (e.key === 'Home') { e.preventDefault(); p.seek(0); }
              else if (e.key === 'End') { e.preventDefault(); p.seek(p.duration || 0); }
            }}
            title="Seek (arrow keys)"
          >
            <div style={{height:4,marginTop:4,background:'#000'}}><div style={{width:`${pct}%`,height:'100%',background:skin.textColor||'#00e000'}}/></div>
          </div>
          {btn(16,'Previous',p.prev)} {btn(39,'Play / Pause',p.togglePlay,22,'Space')} {btn(61,'Pause',p.togglePlay,22,'Space')} {btn(84,'Stop',p.stop)} {btn(106,'Next',p.next)}
          <input type="range" min={0} max={1} step={0.02} value={p.volume} onChange={e=>p.setVolume(Number(e.target.value))} aria-label="Volume" style={{position:'absolute',left:160,top:88,width:80,accentColor:'#8f7fd0'}}/>
          <button onClick={()=>setShowEq(s=>!s)} title="Equalizer" aria-label="Equalizer" aria-pressed={showEq} style={{position:'absolute',left:245,top:88,width:22,height:18,opacity:.85,fontSize:8}}>EQ</button>
          <button onClick={()=>setShowPl(s=>!s)} title="Playlist" aria-label="Playlist" aria-pressed={showPl} style={{position:'absolute',left:245,top:66,width:22,height:18,opacity:.85,fontSize:8}}>PL</button>
        </>))}
        {showEq && win(S['EQMAIN.BMP']||S['MAIN.BMP']!,'EQUALIZER',<canvas ref={barsRef} width={264} height={84} aria-hidden="true" style={{position:'absolute',left:6,top:28,width:264,height:84}}/>)}
        {showPl && win(S['PLEDIT.BMP']||S['MAIN.BMP']!,'PLAYLIST EDITOR',(
          <div style={{position:'absolute',left:8,top:18,width:259,height:88,overflowY:'auto',background:skin.bgColor||'#000',color:skin.textColor||'#00e000',fontFamily:'monospace',fontSize:10}}>
            {queued.length===0?<div style={{padding:6}}>No tracks — double-click a song in the library.</div>:queued.map((it,i)=>(
              <div key={it.id} className="wa-pl-row" role="button" tabIndex={p.currentItem ? (p.currentItem.id===it.id?0:-1) : (i===0?0:-1)} aria-label={`Play ${it.artist} — ${it.title}`} onDoubleClick={()=>void p.playItem(it,queued)} onKeyDown={(e)=>{ if(e.key==='Home'){ e.preventDefault(); (e.currentTarget.parentElement?.firstElementChild as HTMLElement|null)?.focus(); } if(e.key==='End'){ e.preventDefault(); (e.currentTarget.parentElement?.lastElementChild as HTMLElement|null)?.focus(); } if(e.key==='ArrowDown'){ e.preventDefault(); (e.currentTarget.nextElementSibling as HTMLElement|null)?.focus(); } if(e.key==='ArrowUp'){ e.preventDefault(); (e.currentTarget.previousElementSibling as HTMLElement|null)?.focus(); } if(e.key==='Enter'||e.key===' '){ e.preventDefault(); void p.playItem(it,queued); } }} style={{padding:'1px 4px',cursor:'pointer',background:p.currentItem?.id===it.id?'#2140a0':'transparent',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{i+1}. {it.artist} - {it.title} <span style={{float:'right'}}>{it.durationSec?fmt(it.durationSec):''}</span></div>))}
          </div>))}
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button className="w2k-btn" onClick={onChangeSkin}>🎨 Change skin…</button>
          <button className="w2k-btn" onClick={p.cycleRepeat} aria-pressed={p.repeat!=='off'}>Repeat: {p.repeat.toUpperCase()}</button>
          <button className="w2k-btn" onClick={p.toggleShuffle} aria-pressed={p.shuffle}>{p.shuffle?'✓ ':''}Shuffle</button>
          <button className="w2k-btn" onClick={() => { onExit(); requestAnimationFrame(() => document.getElementById('winamp-mode-toggle')?.focus()); }}>Exit Winamp mode</button>
          <span style={{alignSelf:'center',fontSize:11}}>{skin.name}</span>
        </div>
      </div>
    </div>);
}
// Bundled placeholder shipped in the repo (public/skins/), plus any .wsz
// files found in the Haven library (Arkiv feed -> IPFS/Filecoin media).
const PLACEHOLDER_SKIN = {
  file: 'd632abee67ceb6878aa5ba3770bb7894.wsz',
  name: '(Tenchi Muyo!) Aeka',
  author: 'Elwen Skye',
};
export function SkinPicker({open,onClose,activeId,candidates,onPickItem,onPickCandidate,onRefresh}:{open:boolean;onClose:()=>void;activeId:string|null;candidates:{item:MediaItem;label:string}[];onPickItem:(s:WinampSkin)=>void;onPickCandidate:(c:{item:MediaItem;label:string})=>Promise<WinampSkin>;onRefresh:()=>void}){
  const [loadingId,setLoadingId]=useState<string|null>(null); const [error,setError]=useState<string|null>(null);
  const modalRef=useRef<HTMLDivElement>(null);
  const closeRef=useRef(onClose); closeRef.current=onClose;
  useEffect(()=>{
    if(!open) return;
    const prev=document.activeElement as HTMLElement|null;
    modalRef.current?.querySelector<HTMLButtonElement>('.wa-skin-card')?.focus();
    const onKey=(e:KeyboardEvent)=>{ if(e.key==='Escape') closeRef.current(); };
    window.addEventListener('keydown',onKey);
    return ()=>{ window.removeEventListener('keydown',onKey); prev?.focus?.(); };
  },[open]);
  if(!open) return null;
  const pickBundled = async () => {
    setLoadingId(PLACEHOLDER_SKIN.file); setError(null);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}skins/${PLACEHOLDER_SKIN.file}`);
      if (!res.ok) throw new Error("That skin couldn't be loaded.");
      onPickItem(await parseWsz(await res.arrayBuffer(), PLACEHOLDER_SKIN.file, PLACEHOLDER_SKIN.name));
    } catch (e) { setError("That skin couldn't be loaded."); }
    finally { setLoadingId(null); }
  };
  return (<div className="wa-modal-back" onClick={onClose}><div ref={modalRef} className="wa-modal" role="dialog" aria-modal="true" aria-label="Choose a Winamp skin" onClick={e=>e.stopPropagation()}>
    <div className="wa-modal-head"><strong>Pick a skin</strong><button className="w2k-btn w2k-btn-xs" onClick={onClose} aria-label="Close">✕</button></div>
    <p className="wa-modal-sub">Pick a skin.</p>
    <div className="wa-skin-grid">
      <button className={`wa-skin-card ${activeId===PLACEHOLDER_SKIN.file?'active':''}`} onClick={()=>void pickBundled()} disabled={!!loadingId}>
        <span className="wa-skin-preview"><span style={{fontSize:28}}>🎛️</span></span>
        <strong>{PLACEHOLDER_SKIN.name}</strong>
        <small>{PLACEHOLDER_SKIN.author}</small>
        {loadingId===PLACEHOLDER_SKIN.file&&<small>Loading skin…</small>}
      </button>
      {candidates.map(c=>(<button key={c.item.id} className={`wa-skin-card ${activeId===c.item.id?'active':''}`} disabled={!!loadingId}
        onClick={async()=>{setLoadingId(c.item.id); setError(null);
          try{ onPickItem(await onPickCandidate(c)); }
          catch(e){ setError("That skin couldn't be loaded."); } finally{ setLoadingId(null); }}}>
        <span className="wa-skin-preview"><span style={{fontSize:28}}>🎛️</span></span>
        <strong>{c.label}</strong>
        <small>{c.item.artist} · shared file{c.item.sizeBytes?` · ${(c.item.sizeBytes/1024).toFixed(0)} KB`:''}{c.item.encrypted?' · locked file':''}</small>
        {loadingId===c.item.id&&<small>Loading skin…</small>}
      </button>))}
    </div>
    {candidates.length===0&&<p className="wa-modal-sub">No skins shared yet. Share a .wsz file and it will show up here.</p>}
    {error&&<p className="wa-modal-sub" role="alert">⚠ {error}</p>}
    <div className="wa-modal-foot"><button className="w2k-btn" onClick={onRefresh}>↻ Look again</button><button className="w2k-btn" onClick={onClose}>Cancel</button></div>
  </div></div>);
}
