// .wsz = ZIP of BMP sprites (Winamp 2.x classic skins). Minimal ZIP reader:
// central-directory walk + stored/deflate via DecompressionStream (no deps).
export interface WinampSkin {
  id: string; name: string; source: 'builtin' | 'library';
  itemId?: string;
  sprites: Partial<Record<string, string>>; // upper-case basename -> object/data URL
  textColor?: string; bgColor?: string;
  scale: number; // sprite width / 275 (many skins ship 2x)
}
const dec = new TextDecoder();
function u16(b:Uint8Array,o:number){return b[o]|(b[o+1]<<8)}
function u32(b:Uint8Array,o:number){return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0}
const MAX_ENTRY_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 256;
async function inflate(data:Uint8Array):Promise<Uint8Array>{
  const s=new Blob([data.slice().buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  // Stream with a hard cap: arrayBuffer() would happily materialize a
  // zip-bomb entry (a few hundred KB compressing to gigabytes) in RAM.
  const reader=s.getReader(); const chunks:Uint8Array[]=[]; let total=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done) break;
    total+=value.byteLength;
    if(total>MAX_ENTRY_BYTES){ await reader.cancel().catch(()=>undefined); throw new Error('That .wsz entry is too large to be a skin.'); }
    chunks.push(value);
  }
  const out=new Uint8Array(total); let off=0;
  for(const c of chunks){ out.set(c,off); off+=c.byteLength; }
  return out;
}
export async function unzipWsz(bytes:ArrayBuffer):Promise<Map<string,Uint8Array>>{
  const b=new Uint8Array(bytes); const out=new Map<string,Uint8Array>();
  let eocd=-1; for(let i=b.length-22;i>=0;i--){if(u32(b,i)===0x06054b50){eocd=i;break}}
  if(eocd<0) throw new Error('Not a .wsz file (ZIP archive not found).');
  const count=u16(b,eocd+10); let off=u32(b,eocd+16);
  if(count>MAX_ENTRIES) throw new Error('That .wsz has too many files to be a skin.');
  let totalBytes=0;
  for(let n=0;n<count;n++){
    if(u32(b,off)!==0x02014b50) break;
    const method=u16(b,off+10), csize=u32(b,off+20), usize=u32(b,off+24);
    const nlen=u16(b,off+28), elen=u16(b,off+30), clen=u16(b,off+32), lho=u32(b,off+42);
    const name=dec.decode(b.slice(off+46,off+46+nlen)).replace(/\\/g,'/');
    if(u32(b,lho)===0x04034b50 && (method===0||method===8)){
      if(usize>MAX_ENTRY_BYTES) throw new Error('That .wsz entry is too large to be a skin.');
      const ln=u16(b,lho+26), le=u16(b,lho+28), start=lho+30+ln+le;
      const raw=b.slice(start,start+csize);
      const data=method===8?await inflate(raw):raw;
      totalBytes+=data.byteLength;
      if(totalBytes>MAX_TOTAL_BYTES) throw new Error('That .wsz is too large to be a skin.');
      out.set(name.split('/').pop()!.toUpperCase(), data);
    }
    off+=46+nlen+elen+clen;
  }
  return out;
}
/** Release a parsed skin's blob URLs (builtin data-URL sprites are unaffected). */
export function revokeSkinUrls(skin:WinampSkin):void{
  for(const url of Object.values(skin.sprites)) if(url?.startsWith('blob:')) URL.revokeObjectURL(url);
}

export async function parseWsz(bytes:ArrayBuffer,id:string,name:string,itemId?:string):Promise<WinampSkin>{
  const files=await unzipWsz(bytes); const sprites:Partial<Record<string,string>>={};
  let maxMainW=275;
  for(const [k,v] of files){
    if(/\.(BMP)$/.test(k)){
      const url=URL.createObjectURL(new Blob([v.slice().buffer as ArrayBuffer],{type:'image/bmp'}));
      sprites[k]=url;
      if(k==='MAIN.BMP'){ try{const img=new Image(); img.src=url; await img.decode(); maxMainW=img.naturalWidth||275;}catch{} }
    }
  }
  if(!sprites['MAIN.BMP']&&!sprites['PLEDIT.BMP']) throw new Error('This .wsz has no MAIN.BMP / PLEDIT.BMP skin sprites.');
  let textColor='#00e000', bgColor='#000000';
  const ini=files.get('PLEDIT.TXT')||files.get('SKIN.TXT');
  let pleText: string|undefined;
  // PLEDIT.TXT is classic; some skins put colours there.
  if(ini){ const t=dec.decode(ini); const m=t.match(/\[Text\][^\[]*?CurrentItem\s*=\s*(#[0-9a-fA-F]{6})/s)||t.match(/CurrentItem\s*=\s*(#[0-9a-fA-F]{6})/); if(m) textColor=m[1]; const n=t.match(/\[Normal\][^\[]*?NormalBG\s*=\s*(#[0-9a-fA-F]{6})/s); if(n) bgColor=n[1]; pleText=t; }
  void pleText;
  return {id,name,source:'library',itemId,sprites,textColor,bgColor,scale:Math.max(1,Math.round(maxMainW/275)||1)};
}
// Built-in fallback skin drawn on canvas so Winamp mode works with an empty feed.
export function builtinSkin():WinampSkin{
  const mk=(w:number,h:number,fn:(c:CanvasRenderingContext2D)=>void)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;fn(cv.getContext('2d')!);return cv.toDataURL('image/png')};
  const panel=(c:CanvasRenderingContext2D,w:number,h:number)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5a4a8a');g.addColorStop(.5,'#3b2f66');g.addColorStop(1,'#241a4a');c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle='#8f7fd0';c.strokeRect(1,1,w-2,h-2);c.fillStyle='#17102e';c.fillRect(10,22,w-20,36);c.strokeStyle='#000';c.strokeRect(10,22,w-20,36);};
  const main=mk(275,116,c=>{panel(c,275,116);c.fillStyle='#2c2154';c.fillRect(0,0,275,14);c.fillStyle='#cfc4ff';c.font='7px monospace';c.fillText('WINAMP 2.91  (CLASSIC)',4,10);c.fillStyle='#17102e';c.fillRect(62,68,190,12);c.strokeStyle='#000';c.strokeRect(62,68,190,12);c.beginPath();c.moveTo(8,88);c.lineTo(200,88);c.strokeStyle='#cfc4ff';c.stroke();});
  const pledit=mk(275,116,c=>{panel(c,275,116);c.fillStyle='#17102e';c.fillRect(8,16,259,84);c.fillStyle='#00e000';c.font='8px monospace';c.fillText('PLAYLIST EDITOR',12,28);});
  const eq=mk(275,116,c=>{panel(c,275,116);c.fillStyle='#00e000';for(let i=0;i<18;i++)c.fillRect(14+i*14,30+((i*37)%50),8,50);});
  const numbers=mk(180,10,c=>{c.fillStyle='#000';c.fillRect(0,0,180,10);c.fillStyle='#00ff00';c.font='9px monospace';for(let d=0;d<10;d++)c.fillText(String(d),d*18+4,9);});
  return {id:'builtin:classic',name:'Classic (built-in)',source:'builtin',sprites:{'MAIN.BMP':main,'PLEDIT.BMP':pledit,'EQMAIN.BMP':eq,'NUMBERS.BMP':numbers},textColor:'#00e000',bgColor:'#17102e',scale:1};
}
