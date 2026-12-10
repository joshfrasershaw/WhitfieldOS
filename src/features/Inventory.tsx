import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ScanLine, Package, Download, Printer, ArrowLeft, Plus, Search, Flashlight } from 'lucide-react'
import { BarcodeFormat, BinaryBitmap, HybridBinarizer, MultiFormatReader, RGBLuminanceSource, QRCodeWriter } from '@zxing/library'
import './inventory.css'

type Product = {
  id: string
  sku: string
  code: string
  name: string
  quantity: number
  cost_price: number | null
  sale_price: number | null
  supplier: string | null
  category?: string | null
  colour?: string | null
  size?: string | null
  brand?: string | null
  pack_quantity?: number | null
  min_stock?: number | null
  max_stock?: number | null
  version: number
  updated_at: string
  updated_by: string
}
type Action = 'create' | 'count' | 'add' | 'remove' | 'details'
type Screen = 'home' | 'scan' | 'products' | 'edit' | 'matches'
type Draft = { name: string; quantity: string; cost: string; sale: string; supplier: string; category: string; colour: string; size: string; brand: string; packQuantity: string; minStock: string; maxStock: string }
const initialDraft: Draft = { name: '', quantity: '', cost: '', sale: '', supplier: '', category: '', colour: '', size: '', brand: '', packQuantity: '', minStock: '', maxStock: '' }
const money = (n: number | null) => n === null ? '—' : new Intl.NumberFormat('en-GB', {style:'currency',currency:'GBP'}).format(n)

async function api<T>(query = '', data?: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/inventory' + query, data ? {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(data), cache: 'no-store'
  } : {cache:'no-store'})
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Inventory is unavailable. Please try again.')
  return payload as T
}
async function products() {
  const list: Product[] = []
  for (let offset = 0; ; offset += 500) {
    const result = await api<{ products: Product[] }>('?offset=' + offset)
    list.push(...result.products)
    if (result.products.length < 500) return list
  }
}

function rankedMatches(list: Product[], query: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const q = normalize(query)
  const terms = [...new Set(q.split(' ').filter(Boolean))]
  const ranked = list.map(p => {
    const name = normalize(p.name)
    const code = normalize(p.code)
    const sku = normalize(p.sku)
    const fields = [name, code, sku, normalize([p.brand,p.category,p.colour,p.size,p.supplier,p.pack_quantity==null?'':String(p.pack_quantity)].filter(Boolean).join(' '))]
    const words = fields.join(' ').split(' ')
    let hits = 0
    let score = 0
    for (const term of terms) {
      if (words.includes(term)) { hits++; score += 12 }
      else if (term.length >= 2 && fields.some(f => f.includes(term))) { hits++; score += 5 }
    }
    if (q && (name === q || code === q || sku === q)) score += 100
    else if (q && fields.some(f => f.includes(q))) score += 30
    return { p, score: score + hits * 8 + (hits === terms.length ? 25 : 0), hits }
  })
  return ranked.filter(r => r.hits > 0).sort((a,b) => b.score-a.score || a.p.name.localeCompare(b.p.name)).map(r=>r.p)
}
function Camera({ onCode, getTorchPreference, setTorchPreference }: {onCode: (value: string) => void; getTorchPreference: () => boolean; setTorchPreference: (value: boolean) => void}) {
  const video = useRef<HTMLVideoElement>(null)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const [error, setError] = useState('')
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [torchBusy, setTorchBusy] = useState(false)
  const [torchError, setTorchError] = useState('')
  async function toggleTorch() {
    const track = trackRef.current
    if (!track || track.readyState !== 'live' || torchBusy) return
    const next = !torchOn
    setTorchBusy(true)
    setTorchError('')
    try {
      await track.applyConstraints({ advanced: [{torch: next} as MediaTrackConstraintSet] })
      setTorchPreference(next)
      if (trackRef.current === track) setTorchOn(next)
    } catch {
      if (trackRef.current === track) setTorchError('Torch could not be changed on this camera.')
    } finally {
      setTorchBusy(false)
    }
  }
  useEffect(() => {
    let stream: MediaStream | undefined
    let ended = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', {willReadFrequently:true})
    const reader = new MultiFormatReader()
    function stop() {
      ended = true
      if (timer) clearTimeout(timer)
      if (trackRef.current && stream?.getVideoTracks().includes(trackRef.current)) trackRef.current = null
      stream?.getTracks().forEach(track => track.stop())
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !ctx) throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})
        if (ended) { stream.getTracks().forEach(track=>track.stop()); return }
        const v = video.current
        if (!v) { stop(); return }
        v.srcObject = stream
        await v.play()
        if (ended) return
        const track = stream.getVideoTracks()[0]
        if (track) {
          trackRef.current = track
          const capabilities = track.getCapabilities?.() as (MediaTrackCapabilities & {torch?: boolean | boolean[]}) | undefined
          const supported = capabilities?.torch === true || (Array.isArray(capabilities?.torch) && capabilities.torch.includes(true))
          setTorchAvailable(supported)
          if (supported && getTorchPreference()) {
            try {
              await track.applyConstraints({ advanced: [{torch: true} as MediaTrackConstraintSet] })
              if (!ended) setTorchOn(true)
            } catch {
              if (!ended) setTorchError('Torch could not be restored on this camera.')
            }
          }
        }
        if (ended) return
        function scan() {
          if (ended || !v || !ctx) return
          if (v.readyState >= 2 && v.videoWidth) {
            const w = Math.min(960, v.videoWidth)
            const h = Math.round(v.videoHeight * w / v.videoWidth)
            canvas.width = w
            canvas.height = h
            ctx.drawImage(v, 0, 0, w, h)
            const rgba = ctx.getImageData(0,0,w,h).data
            const pixels = new Uint8ClampedArray(w*h)
            for (let i=0;i<pixels.length;i++) pixels[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])/4
            try {
              const result = reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels,w,h))))
              const code = result.getText()
              if (code) { stop(); onCode(code); return }
            } catch { /* No readable barcode in this frame. */ }
          }
          timer = setTimeout(scan, 220)
        }
        scan()
      } catch {
        if (!ended) setError('Camera unavailable. Allow camera access or enter the part number below.')
        stream?.getTracks().forEach(track=>track.stop())
      }
    }
    void start()
    return stop
  }, [onCode, getTorchPreference])
  return <div className="inventory-camera">
    <video ref={video} autoPlay playsInline muted aria-label="Barcode camera preview" />
    {!error && <div className="inventory-target" aria-hidden="true" />}
    {!error && <button type="button" aria-label={torchOn?'Turn torch off':'Turn torch on'} aria-pressed={torchOn} disabled={!torchAvailable||torchBusy} onClick={()=>void toggleTorch()} style={{position:'absolute',top:10,right:10,zIndex:2,display:'inline-flex',alignItems:'center',gap:6,minHeight:44,padding:'8px 12px',borderRadius:10,border:'1px solid rgba(255,255,255,.5)',background:torchOn?'#71b0ff':'rgba(0,0,0,.7)',color:torchOn?'#142c46':'white',fontWeight:600}}><Flashlight size={18}/>{torchAvailable?(torchOn?'Torch on':'Torch off'):'Torch unavailable'}</button>}
    {torchError && !error && <p role="status" style={{position:'absolute',bottom:0,left:0,right:0,margin:8,fontSize:13}}>{torchError}</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], {type}))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function exportCsv(list: Product[]) {
  const cell = (value: unknown) => {
    let text = String(value ?? '')
    if (/^[=+@\-\t\r\n]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"','""') + '"'
  }
  const rows = [['SKU','Barcode / part number','Product','Brand','Category','Colour','Size','Units per pack','Quantity','Minimum stock','Maximum stock','Suggested reorder','Cost ex VAT','Sale ex VAT','Supplier','Last updated','Updated by'],...list.map(p=>[p.sku,p.code,p.name,p.brand,p.category,p.colour,p.size,p.pack_quantity,p.quantity,p.min_stock,p.max_stock,p.min_stock != null && p.max_stock != null && p.quantity < p.min_stock ? p.max_stock-p.quantity : '',p.cost_price,p.sale_price,p.supplier,p.updated_at,p.updated_by])]
  download('Whitfield-inventory.csv', '\uFEFF' + rows.map(r=>r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8')
}
function exportLabels(list: Product[]) {
  const escape = (value: string) => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] || c))
  const writer = new QRCodeWriter()
  const labels = list.map(p => {
    const matrix = writer.encode(p.sku, BarcodeFormat.QR_CODE, 0, 0, new Map())
    const w=matrix.getWidth(),h=matrix.getHeight()
    let path=''
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(matrix.get(x,y))path+='M'+x+' '+y+'h1v1h-1z'
    return '<article><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg><strong>'+escape(p.sku)+'</strong><span>'+escape([p.brand && !p.name.toLowerCase().startsWith(p.brand.toLowerCase()) ? p.brand : '',p.name,p.colour,p.size,p.pack_quantity==null?'':p.pack_quantity+' per pack'].filter(Boolean).join(' · '))+'</span></article>'
  }).join('')
  download('Whitfield-SKU-labels.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>Whitfield SKU labels</title><style>body{font:12px Arial;display:grid;grid-template-columns:repeat(auto-fill,minmax(45mm,1fr));gap:3mm}article{border:1px dashed #aaa;min-height:34mm;text-align:center;padding:2mm;break-inside:avoid}svg{display:block;width:24mm;height:24mm;margin:auto}strong,span{display:block;overflow-wrap:anywhere}@media print{body{margin:0}}</style><body>'+labels+'</body></html>','text/html;charset=utf-8')
}
export default function Inventory() {
  const [reorderOnly,setReorderOnly]=useState(()=>new URLSearchParams(window.location.search).get('view')==='reorder')
  const [screen,setScreen]=useState<Screen>(()=>new URLSearchParams(window.location.search).get('view')==='reorder'?'products':'home')
  const [origin,setOrigin]=useState<'scan'|'products'>('scan')
  const [code,setCode]=useState('')
  const [product,setProduct]=useState<Product|null>(null)
  const [action,setAction]=useState<Action>('create')
  const [draft,setDraft]=useState<Draft>(initialDraft)
  const [tally,setTally]=useState(false)
  const [tallyCount,setTallyCount]=useState(0)
  const [list,setList]=useState<Product[]>([])
  const [matches,setMatches]=useState<Product[]>([])
  const [matchQuery,setMatchQuery]=useState('')
  const [exactMatch,setExactMatch]=useState(false)
  const [search,setSearch]=useState('')
  const [busy,setBusy]=useState(()=>new URLSearchParams(window.location.search).get('view')==='reorder')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [lastSaved,setLastSaved]=useState<Product|null>(null)
  const torchPreference=useRef(false)
  const getTorchPreference=useCallback(()=>torchPreference.current,[])
  const setTorchPreference=useCallback((value:boolean)=>{torchPreference.current=value},[])
  const [cameraKey,setCameraKey]=useState(0)
  const requestBusy=useRef(false)
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).get('view')!=='reorder') return
    let active=true
    void products().then(p=>{if(active)setList(p)}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load products.')}).finally(()=>{if(active)setBusy(false)})
    return ()=>{active=false}
  },[])
  const setField=(field:keyof Draft,value:string)=>setDraft(d=>({...d,[field]:value}))
  const selectProduct=useCallback((p:Product|null, identifier:string, from:'scan'|'products', manualName = '')=>{
    setProduct(p)
    setCode(identifier)
    setOrigin(from)
    setAction(p?'count':'create')
    setTally(false)
    setDraft(p?{name:p.name,quantity:String(p.quantity),cost:p.cost_price===null?'':String(p.cost_price),sale:p.sale_price===null?'':String(p.sale_price),supplier:p.supplier||'',category:p.category||'',colour:p.colour||'',size:p.size||'',brand:p.brand||'',packQuantity:p.pack_quantity==null?'':String(p.pack_quantity),minStock:p.min_stock==null?'':String(p.min_stock),maxStock:p.max_stock==null?'':String(p.max_stock)}:{...initialDraft,name:manualName})
    setScreen('edit')
  },[])
  const lookup=useCallback(async (value:string, manual = false)=>{
    if(requestBusy.current)return
    const identifier=value.trim()
    if(!identifier||identifier.length>128){setError('Enter a valid barcode or part number.');return}
    requestBusy.current=true
    setBusy(true);setError('');setNotice('')
    try{
      const result=await api<{product:Product|null}>('?code='+encodeURIComponent(identifier))
      if (manual) {
        const all = await products()
        const ranked = rankedMatches(all, identifier)
        const exact = result.product
        setMatches(exact ? [exact,...ranked.filter(p=>p.id!==exact.id)] : ranked)
        setExactMatch(Boolean(exact))
        setMatchQuery(identifier)
        setCode(identifier)
        setScreen('matches')
      } else selectProduct(result.product,identifier,'scan')
    }catch(e){setError(e instanceof Error?e.message:'Lookup failed.');setCameraKey(k=>k+1)}
    finally{requestBusy.current=false;setBusy(false)}
  },[selectProduct])
  async function openProducts() {
    setScreen('products');setBusy(true);setError('')
    try{setList(await products())}catch(e){setError(e instanceof Error?e.message:'Unable to load products.')}
    finally{setBusy(false)}
  }
  function startScan() {
    setCode('');setMatches([]);setMatchQuery('');setError('');setScreen('scan');setCameraKey(k=>k+1)
  }
  async function addOneAndScan() {
    if (!product || origin !== 'scan' || requestBusy.current) return
    requestBusy.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api<{ product: Product }>('', {
        action: 'add',
        id: product.id,
        version: product.version,
        quantity: 1,
      })
      setLastSaved(result.product)
      setNotice(result.product.name + ' · +1 added · ' + result.product.quantity + ' in stock')
      startScan()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to add stock.')
    } finally {
      requestBusy.current = false
      setBusy(false)
    }
  }
  async function editLastSaved() {
    if (!lastSaved || requestBusy.current) return
    requestBusy.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api<{product:Product|null}>('?code='+encodeURIComponent(lastSaved.sku))
      if (!result.product || result.product.id !== lastSaved.id) throw new Error('The last saved product could not be found.')
      selectProduct(result.product,result.product.code,'scan')
      setAction('details')
    } catch(e) {
      setError(e instanceof Error?e.message:'Unable to open the last saved product.')
    } finally {
      requestBusy.current=false
      setBusy(false)
    }
  }
  async function save(event:FormEvent) {
    event.preventDefault()
    if(requestBusy.current || tally)return
    const payload: Record<string,unknown>={action}
    if(product){payload.id=product.id;payload.version=product.version}
    if(action==='create')payload.code=code
    if(action!=='details'){
      const q=Number(draft.quantity)
      if(!draft.quantity.trim()||!Number.isSafeInteger(q)||q<0||(['add','remove'].includes(action)&&q===0)){setError('Enter a valid stock quantity.');return}
      payload.quantity=q
    }
    if(action==='create'||action==='details'){
      payload.name=draft.name.trim();payload.supplier=draft.supplier.trim()||null
      payload.category = draft.category.trim() || null
      payload.colour = draft.colour.trim() || null
      payload.size = draft.size.trim() || null
      payload.brand = draft.brand.trim() || null
      const packQuantity = draft.packQuantity.trim() === '' ? null : Number(draft.packQuantity)
      if (packQuantity !== null && (!Number.isSafeInteger(packQuantity) || packQuantity < 1 || packQuantity > 2147483647)) { setError('Enter a positive whole number for units per pack, or leave blank.'); return }
      payload.pack_quantity = packQuantity
      const min = draft.minStock.trim() === '' ? null : Number(draft.minStock)
      const max = draft.maxStock.trim() === '' ? null : Number(draft.maxStock)
      if ((min === null) !== (max === null) || (min !== null && max !== null && (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < min || max > 2147483647))) {
        setError('Enter both minimum and maximum stock levels, with maximum at least minimum, or leave both blank.')
        return
      }
      payload.min_stock = min
      payload.max_stock = max
      payload.cost_price=draft.cost===''?null:Number(draft.cost)
      payload.sale_price=draft.sale===''?null:Number(draft.sale)
    }
    requestBusy.current=true;setBusy(true);setError('')
    try {
      const result=await api<{product:Product}>('',payload)
      setLastSaved(result.product)
      setNotice(result.product.name+' saved · '+result.product.quantity+' in stock')
      if(origin==='products')await openProducts()
      else startScan()
    } catch(e){setError(e instanceof Error?e.message:'Save failed.')}
    finally{requestBusy.current=false;setBusy(false)}
  }
  const visible=list.filter(p=>(!reorderOnly || (p.min_stock != null && p.max_stock != null && p.quantity < p.min_stock)) && [p.name,p.code,p.sku,p.brand||'',p.supplier||'',p.category||'',p.colour||'',p.size||'',p.pack_quantity==null?'':String(p.pack_quantity)].some(v=>v.toLowerCase().includes(search.toLowerCase())))
  return <section className="inventory-workspace">
    <header className="inventory-header">
      {screen!=='home'&&<button type="button" className="inventory-back" disabled={busy} onClick={()=>{setError('');if(screen==='edit'&&origin==='scan')startScan();else if(screen==='edit')setScreen('products');else if(screen==='matches')startScan();else setScreen('home')}}><ArrowLeft size={20}/> Back</button>}
      <h1>Inventory &amp; Purchasing</h1>
      <p>{screen==='scan'?'Scan a barcode or search by product name, part number or SKU.':screen==='edit'?'Update stock and product information.':screen==='products'?'Manage stock, suppliers and SKU labels.':'Stock management and product records.'}</p>
    </header>
    {notice && screen!=='edit' && <div className="inventory-notice" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10}}><span role="status" style={{minWidth:0,overflowWrap:'anywhere'}}>{notice}</span>{screen==='scan' && lastSaved && <button type="button" className="inventory-primary" disabled={busy} onClick={()=>void editLastSaved()} style={{flexShrink:0}}>Edit</button>}</div>}
    {error&&<p className="inventory-error" role="alert">{error}</p>}
    {screen==='home'&&<div className="inventory-cards">
      <button onClick={startScan}><ScanLine size={30}/><strong>Stock take</strong><span>Scan, count and update stock</span></button>
      <button onClick={()=>{setReorderOnly(false);void openProducts()}}><Package size={30}/><strong>Product inventory</strong><span>Stock, pricing, suppliers and labels</span></button>
    </div>}
    {screen==='scan'&&<div className="inventory-panel">
      {!busy&&<Camera key={cameraKey} onCode={lookup} getTorchPreference={getTorchPreference} setTorchPreference={setTorchPreference}/>}
      {busy&&<p role="status">Checking inventory…</p>}
      <form className="inventory-form" onSubmit={e=>{e.preventDefault();void lookup(code,true)}}>
        <label>Product name, barcode or part number<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" maxLength={128} placeholder="e.g. A17 or grip adhesive" required/></label>
        <button className="inventory-primary" disabled={busy}>Find product</button>
      </form>
    </div>}
    {screen==='matches' && <div className="inventory-panel inventory-form">
      <form className="inventory-form" onSubmit={e=>{e.preventDefault();void lookup(code,true)}}>
        <label>Search inventory<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" maxLength={128} required /></label>
        <button className="inventory-primary" disabled={busy}>Search again</button>
      </form>
      <h2>{matches.length ? matches.length + (matches.length === 1 ? ' possible match' : ' possible matches') : 'No matches found'}</h2>
      {matches.map((p,i)=><div key={p.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,borderTop:'1px solid #dce3e7',padding:'12px 0'}}>
        <div style={{minWidth:0,overflowWrap:'anywhere'}}>
          {i===0 && <small style={{display:'block',color:'#235994',fontWeight:700}}>Best match</small>}
          <strong>{p.name}</strong>
          <small style={{display:'block'}}>{[p.brand,p.colour,p.size,p.pack_quantity==null?'':p.pack_quantity+' per pack',p.sku].filter(Boolean).join(' · ')}</small>
          <small>{p.quantity} in stock</small>
        </div>
        <button className="inventory-primary" disabled={busy} onClick={()=>selectProduct(p,p.code,'scan')}>Edit</button>
      </div>)}
      {!exactMatch && <button className="inventory-primary" disabled={busy || code.trim()!==matchQuery} onClick={()=>selectProduct(null,matchQuery,'scan',matchQuery)}>Create new product</button>}
      <button className="inventory-back" disabled={busy} onClick={startScan}>Return to scanner</button>
    </div>}
    {screen==='edit'&&<form className="inventory-panel inventory-form" onSubmit={save}>
      <div><h2>{product?.name||'New product'}</h2><p>{product?product.sku+' · '+product.quantity+' in stock': 'A unique SKU will be generated automatically.'}</p><small>Barcode / part number: {code}</small>{product && [product.brand, product.category, product.colour, product.size, product.pack_quantity==null?'':product.pack_quantity+' per pack'].some(Boolean) && <p>{[product.brand, product.category, product.colour, product.size, product.pack_quantity==null?'':product.pack_quantity+' per pack'].filter(Boolean).join(' · ')}</p>}{product && product.min_stock != null && product.max_stock != null && <p>Min / max: {product.min_stock} / {product.max_stock}{product.quantity < product.min_stock && <strong style={{color:'#a52b21'}}> · Order {product.max_stock-product.quantity}</strong>}</p>}</div>
      {product && origin === 'scan' && !tally && (
        <button
          type="button"
          className="inventory-primary"
          style={{ minHeight: 58, fontSize: 18 }}
          disabled={busy}
          onClick={() => void addOneAndScan()}
        >
          {busy ? 'Saving…' : '+1 & scan next'}
        </button>
      )}
      {product&&!tally&&<div className="inventory-actions" aria-label="Stock action">
        {([['count','Set stock count'],['add','Add stock'],['remove','Remove stock'],['details','Edit product & pricing']] as const).map(([id,label])=><button type="button" key={id} disabled={busy} aria-pressed={action===id} onClick={()=>{setTally(false);setAction(id);setField('quantity',id==='count'?String(product.quantity):'')}}>{label}</button>)}
      </div>}
      {(action==='create'||action==='details')&&<>
        <label>Product name<input value={draft.name} onChange={e=>setField('name',e.target.value)} required maxLength={200}/></label>
        <label>Brand (optional)<input value={draft.brand} onChange={e=>setField('brand',e.target.value)} maxLength={120} placeholder="e.g. Worcester Bosch" /></label>
        <label>Category (optional)<input value={draft.category} onChange={e=>setField('category',e.target.value)} maxLength={120} placeholder="e.g. Sealants" /></label>
        <label>Product colour (optional)<input value={draft.colour} onChange={e=>setField('colour',e.target.value)} maxLength={120} placeholder="e.g. White or Clear" /></label>
        <label>Product size / dimensions (optional)<input value={draft.size} onChange={e=>setField('size',e.target.value)} maxLength={120} placeholder="e.g. 450 ml, 22 mm or 6.3 × 80 mm" /></label>
        <label>Units per pack (optional)<input type="number" inputMode="numeric" min="1" max="2147483647" step="1" value={draft.packQuantity} onChange={e=>setField('packQuantity',e.target.value)} placeholder="e.g. 100 screws per box" /></label>
        <small>Stock quantity and cost are per stocked item or pack, not multiplied by units per pack.</small>
        <label>Cost price (£ ex VAT, optional)<input type="number" min="0" step="0.01" value={draft.cost} onChange={e=>setField('cost',e.target.value)}/></label>
        <label>Selling price (£ ex VAT, optional)<input type="number" min="0" step="0.01" value={draft.sale} onChange={e=>setField('sale',e.target.value)}/></label>
        <label>Supplier (optional)<input value={draft.supplier} maxLength={200} onChange={e=>setField('supplier',e.target.value)}/></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
          <label>Minimum stock (optional)<input type="number" inputMode="numeric" min="0" max="2147483647" step="1" value={draft.minStock} onChange={e=>setField('minStock',e.target.value)} placeholder="Reorder below" /></label>
          <label>Maximum stock (optional)<input type="number" inputMode="numeric" min="0" max="2147483647" step="1" value={draft.maxStock} onChange={e=>setField('maxStock',e.target.value)} placeholder="Reorder up to" /></label>
        </div>
        <small>When stock falls below the minimum, Home will suggest ordering up to the maximum. Leave both blank to disable alerts.</small>
      </>}
      {action !== 'details' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <label htmlFor="inventory-quantity">
            {action === 'add' ? 'Quantity to add' : action === 'remove' ? 'Quantity to remove' : 'Quantity in stock (packs or individual items)'}
          </label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            <input
              id="inventory-quantity"
              type="number"
              inputMode="numeric"
              min={action === 'add' || action === 'remove' ? 1 : 0}
              step="1"
              value={draft.quantity}
              onChange={e => setField('quantity', e.target.value)}
              required
              disabled={busy || tally}
              style={{ flex: 1, width: 0 }}
            />
            <button
              type="button"
              className="inventory-primary"
              aria-expanded={tally}
              aria-controls="inventory-tally"
              disabled={busy}
              style={{ flexShrink: 0 }}
              onClick={() => {
                if (!tally) setTallyCount(0)
                setTally(!tally)
              }}
            >
              Click counter
            </button>
          </div>
          {tally && (
            <div id="inventory-tally" style={{ display: 'grid', gap: 10, padding: 14, border: '1px solid #dce3e7', borderRadius: 12 }}>
              <output
                aria-live="polite"
                aria-label="Counted quantity"
                style={{ textAlign: 'center', fontSize: 56, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              >
                {tallyCount}
              </output>
              <button
                type="button"
                className="inventory-primary"
                style={{ minHeight: 108, fontSize: 26, touchAction: 'manipulation' }}
                disabled={busy}
                onClick={() => setTallyCount(n => Math.min(2147483647, n + 1))}
              >
                +1
              </button>
              <div className="inventory-actions">
                <button type="button" disabled={busy || tallyCount === 0} onClick={() => setTallyCount(n => Math.max(0, n - 1))}>
                  Undo −1
                </button>
                <button type="button" disabled={busy} onClick={() => setTally(false)}>
                  Cancel
                </button>
              </div>
              <button
                type="button"
                className="inventory-primary"
                disabled={busy || ((action === 'add' || action === 'remove') && tallyCount === 0)}
                onClick={() => {
                  setField('quantity', String(tallyCount))
                  setTally(false)
                }}
              >
                Use count
              </button>
            </div>
          )}
        </div>
      )}
      <button className="inventory-primary" disabled={busy || tally}>{busy?'Saving…':origin==='scan'?'Save & scan next':'Save changes'}</button>
    </form>}
    {screen==='products'&&<div className="inventory-panel">
      <div className="inventory-toolbar">
        <button className="inventory-primary" disabled={busy} onClick={startScan}><Plus size={18}/> Add / scan</button>
        <button disabled={busy||!list.length} onClick={()=>exportCsv(list)}><Download size={18}/> Download CSV</button>
        <button disabled={busy||!list.length} onClick={()=>exportLabels(list)}><Printer size={18}/> Download QR labels</button>
      </div>
      <label className="inventory-search"><Search size={18}/><input aria-label="Search stock" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product, SKU, brand, category, colour or size"/></label>
      <label style={{display:'flex',alignItems:'center',gap:8,marginBottom:12}}><input type="checkbox" checked={reorderOnly} onChange={e=>setReorderOnly(e.target.checked)}/> Show only stock to reorder</label>
      {busy?<p role="status">Loading inventory…</p>:<><p>{visible.length} products</p>
      <div className="inventory-table-wrap"><table><thead><tr><th>Product / SKU</th><th>Stock</th><th>Min / max</th><th>To order</th><th>Cost</th><th>Sale</th><th>Supplier</th><th>Action</th></tr></thead><tbody>
        {visible.map(p=><tr key={p.id}><td><strong>{p.name}</strong>{[p.brand,p.category,p.colour,p.size,p.pack_quantity==null?'':p.pack_quantity+' per pack'].some(Boolean)&&<small>{[p.brand,p.category,p.colour,p.size,p.pack_quantity==null?'':p.pack_quantity+' per pack'].filter(Boolean).join(' · ')}</small>}<small>{p.sku} · {p.code}</small></td><td>{p.quantity}</td><td>{p.min_stock == null || p.max_stock == null ? '—' : p.min_stock + ' / ' + p.max_stock}</td><td>{p.min_stock != null && p.max_stock != null && p.quantity < p.min_stock ? <strong style={{color:'#a52b21'}}>{p.max_stock-p.quantity}</strong> : '—'}</td><td>{money(p.cost_price)}</td><td>{money(p.sale_price)}</td><td>{p.supplier||'—'}</td><td><button onClick={()=>selectProduct(p,p.code,'products')}>Edit</button></td></tr>)}
      </tbody></table></div>{!visible.length&&!error&&<p>{reorderOnly?'No products below their minimum.':'No matching products. Start with a stock take.'}</p>}</>}
    </div>}
  </section>
}
