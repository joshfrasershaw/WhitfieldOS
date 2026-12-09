import { useEffect, useState } from 'react'
type Point = {lat:number;lng:number}
type Staff = {id:string;name:string;point:Point|null;locationAt:string;status:string}
type Job = {id:string;number:string;status:string;address:string;area:string;point:Point|null;valuePence:number|null;completionDay:string;scheduledEndDay:string;invoiceDay:string}
type Activity = {id:string;jobId:string;staffId:string;start:string;end:string}
type Data = {checkedAt:string;staff:Staff[];jobs:Job[];activities:Activity[]}
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const shift = (d:string,n:number) => new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
const money = (p:number|null) => p===null?'Not available':(p/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'})
const time = (d:string) => d.slice(11,16)
const dayLabel = (d:string) => new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})
function JobLink({job}:{job:Job}) {
  return <a href={'https://go.servicem8.com/OpenJob/'+job.id} target="_blank" rel="noreferrer">#{job.number || 'Job'}</a>
}
export default function Dispatch(){
  const [start,setStart]=useState(today)
  const [days,setDays]=useState(1)
  const [staffId,setStaffId]=useState('')
  const [view,setView]=useState<'schedule'|'map'>('schedule')
  const [showList,setShowList]=useState(false)
  const [data,setData]=useState<Data|null>(null)
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  const [refresh,setRefresh]=useState(0)
  const end=shift(start,days-1)
  useEffect(()=>{
    const controller=new AbortController()
    const timeout=window.setTimeout(()=>{setError('ServiceM8 request timed out. Please refresh.');setLoading(false);controller.abort()},30000)
    fetch('/api/servicem8/dispatch?'+new URLSearchParams({start,end}),{signal:controller.signal,credentials:'same-origin'}).then(async r=>{
      if(!r.ok){const b=await r.json().catch(()=>({}));throw new Error(b.error||'Connection unavailable')}
      const result=await r.json() as Data
      if(!Array.isArray(result.jobs)||!Array.isArray(result.staff)||!Array.isArray(result.activities)) throw new Error('Invalid response')
      window.clearTimeout(timeout)
      if(!controller.signal.aborted){setData(result);setError('');setLoading(false)}
    }).catch(e=>{window.clearTimeout(timeout);if(!controller.signal.aborted){setError(String(e.message));setData(null);setLoading(false)}})
    return ()=>{window.clearTimeout(timeout);controller.abort()}
  },[start,end,refresh])
  function changeDate(d:string){if(d&&d!==start){setLoading(true);setData(null);setStart(d)}}
  function changeDays(n:number){if(n===days)return;setLoading(true);setData(null);setDays(n)}
  const jobs=new Map(data?.jobs.map(j=>[j.id,j])||[])
  const staff=data?.staff.filter(s=>!staffId||s.id===staffId)||[]
  const activities=(data?.activities||[]).filter(a=>!staffId||a.staffId===staffId).sort((a,b)=>a.start.localeCompare(b.start))
  const unique=[...new Set(activities.map(a=>a.jobId))].map(id=>jobs.get(id)).filter((j):j is Job=>!!j)
  // Attribute a job once on completion or its final scheduled day, not per booking.
  const revenueDay=(j:Job)=>j.status==='Completed'?j.completionDay:j.scheduledEndDay
  const eligible=unique.filter(j=>revenueDay(j)>=start&&revenueDay(j)<=end)
  const total=eligible.reduce((s,j)=>s+(j.valuePence??0),0)
  const unknown=eligible.filter(j=>j.valuePence===null).length
  const dateList=Array.from({length:days},(_,i)=>shift(start,i))
  const target=dateList.filter(d=>![0,6].includes(new Date(d+'T12:00:00Z').getUTCDay())).length*800000
  const points=[...staff.filter(s=>s.point).map(s=>({id:s.id,label:s.name,point:s.point!,kind:'staff'})),...unique.filter(j=>j.point).map(j=>({id:j.id,label:'#'+j.number,point:j.point!,kind:'job'}))]
  const bounds=points.length?{minX:Math.min(...points.map(p=>p.point.lng))-.05,maxX:Math.max(...points.map(p=>p.point.lng))+.05,minY:Math.min(...points.map(p=>p.point.lat))-.03,maxY:Math.max(...points.map(p=>p.point.lat))+.03}:null
  return <section className="dispatch-live">
    <div style={{marginBottom:24}}><h1 style={{marginBottom:6}}>Dispatch & Scheduling</h1><p>Manage your engineers, scheduled work and booked revenue.</p></div>
    <div className="panel" style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'center',padding:16}}>
      <button className="button" onClick={()=>changeDate(shift(start,-days))}>Previous</button>
      <label>Date <input type="date" value={start} onChange={e=>changeDate(e.target.value)}/></label>
      <button className="button" onClick={()=>changeDate(shift(start,days))}>Next</button>
      <button className="button" onClick={()=>changeDate(today())}>Today</button>
      <label>Range <select value={days} onChange={e=>changeDays(Number(e.target.value))}><option value={1}>Day</option><option value={3}>3 days</option><option value={7}>Week</option><option value={14}>Fortnight</option><option value={31}>31 days</option></select></label>
      <label>Engineer <select value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">All staff</option>{data?.staff.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <button className="button" onClick={()=>{setLoading(true);setRefresh(n=>n+1)}}>Refresh</button>
    </div>
    <div style={{display:'flex',gap:8,margin:'20px 0 12px',borderBottom:'1px solid #d7dfe3',paddingBottom:10}}>{(['schedule','map'] as const).map(tab=><button key={tab} className="button" style={{background:view===tab?'#465354':'#fff',color:view===tab?'#fff':'#465354',border:'1px solid #cbd5da',padding:'10px 18px'}} aria-pressed={view===tab} onClick={()=>setView(tab)}>{tab==='schedule'?'Calendar schedule':'Dispatch map'}</button>)}<button className="button secondary" style={{marginLeft:'auto'}} aria-expanded={showList} onClick={()=>setShowList(v=>!v)}>Upcoming jobs</button></div>
    {(loading||error)&&<div className="panel" style={{padding:20,minHeight:360}}><h2>{view==='schedule'?'Calendar schedule':'Dispatch map'}</h2><p role={error?'alert':'status'}>{loading?'Loading ServiceM8…':'Connection unavailable: '+error}</p>{view==='schedule'?<div style={{display:'grid',gridTemplateColumns:'repeat('+Math.min(days,7)+',minmax(0,1fr))',minHeight:235,marginTop:16}}>{dateList.slice(0,7).map(d=><div key={d} style={{border:'1px solid #dde3e6',padding:12,background:'#f8fafb'}}><b>{dayLabel(d)}</b><p style={{color:'#687578'}}>Bookings unavailable</p></div>)}</div>:<div style={{background:'#edf1f2',minHeight:235,display:'grid',placeItems:'center',marginTop:16}}><p>Engineer locations unavailable · no positions inferred</p></div>}{showList&&<p>Upcoming appointments unavailable until connected.</p>}</div>}{!loading&&!error&&data&&<>
      <div className="panel" style={{display:'flex',gap:30,flexWrap:'wrap',padding:16}}>
        <div><small>Scheduled billing value · ex VAT</small><h2>{money(total)}{unknown?' + unknown':''}</h2></div>
        <div><small>Company planning target</small><h2>{staffId?'All staff only':money(target)}</h2></div>
        <div><small>Variance</small><h2>{staffId||unknown?'Not available':money(total-target)}</h2></div>
        <div><small>Distinct scheduled jobs</small><h2>{unique.length}</h2></div>
      </div>
      <p><small>Billing line items, not cash received or reconciled revenue. Target £8,000 per weekday; holidays not yet adjusted. Updated {new Date(data.checkedAt).toLocaleTimeString('en-GB',{timeZone:'Europe/London'})}. {unknown} job(s) without a verified line-item value.</small></p>
      {view==='schedule'?<div className="panel" style={{overflowX:'auto',padding:16}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:Math.max(600,days*165)}}><thead><tr><th>Engineer</th>{dateList.map(d=><th key={d} style={{minWidth:155,textAlign:'left',padding:8}}>{dayLabel(d)}<br/><small>{money(eligible.filter(j=>revenueDay(j)===d).reduce((s,j)=>s+(j.valuePence??0),0))}{eligible.some(j=>revenueDay(j)===d&&j.valuePence===null)?' + unknown':''}</small></th>)}</tr></thead><tbody>{staff.map(s=><tr key={s.id}><th style={{textAlign:'left',verticalAlign:'top',padding:8}}>{s.name}</th>{dateList.map(d=><td key={d} style={{verticalAlign:'top',padding:6,border:'1px solid #dce3e8'}}>{activities.filter(a=>a.staffId===s.id&&a.start.slice(0,10)<=d&&a.end.slice(0,10)>=d&&a.end!==d+' 00:00:00').map(a=>{const j=jobs.get(a.jobId);return j&&<div key={a.id} style={{background:'#eaf3ff',color:'#243b53',borderLeft:'3px solid #71b0ff',padding:8,marginBottom:6,borderRadius:4}}><b>{time(a.start)}–{time(a.end)}</b><br/><JobLink job={j}/><br/>{j.area||j.address}<br/>{j.status}<br/><b>{money(j.valuePence)}</b></div>})}</td>)}</tr>)}</tbody></table>{!activities.length&&<p>No scheduled jobs for the selected dates.</p>}</div>:<div className="panel" style={{padding:16}}><h2>Location overview</h2><p>Geographic position plot, not a street map. Locations are last reported by ServiceM8; refresh to update.</p>{bounds&&<svg viewBox="0 0 800 440" role="img" aria-label="Relative locations of selected engineers and jobs" style={{width:'100%',background:'#edf2e8',borderRadius:8}}>{points.map(p=>{const x=35+(p.point.lng-bounds.minX)/(bounds.maxX-bounds.minX)*730;const y=405-(p.point.lat-bounds.minY)/(bounds.maxY-bounds.minY)*370;return <g key={p.kind+p.id}><circle cx={x} cy={y} r={p.kind==='staff'?8:5} fill={p.kind==='staff'?'#1565c0':'#565c5d'}/><text x={x+10} y={y-7} fontSize="12" fill="#243b53">{p.label}</text></g>})}</svg>}{!points.length&&<p>No valid coordinates available.</p>}{staff.map(s=><div key={s.id} style={{padding:8}}><b>{s.name}</b> · {s.status||'Status unavailable'} · {s.locationAt||'Location timestamp unavailable'} {s.point&&<a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.point.lat+','+s.point.lng)} target="_blank" rel="noreferrer">Open map</a>}</div>)}</div>}
      {showList&&<div className="panel" style={{padding:16}}><h2>Selected appointments</h2>{dateList.map(d=><div key={d}><h3>{dayLabel(d)}</h3>{activities.filter(a=>a.start.slice(0,10)===d).map(a=>{const j=jobs.get(a.jobId);return j&&<p key={a.id}>{time(a.start)} · {data.staff.find(s=>s.id===a.staffId)?.name||'Unknown staff'} · <JobLink job={j}/> · {j.address} · {money(j.valuePence)}</p>})}</div>)}</div>}
    </>}
  </section>
}
