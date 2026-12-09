import type { ServiceM8Env } from './servicem8'

type RecordRow = Record<string, unknown>
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (value: unknown) => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
const num = (value: unknown) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value)) ? Number(value) : null
const validId = (value: unknown) => uuidPattern.test(str(value))
const safeDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
const shift = (value: string, days: number) => new Date(Date.parse(value) + days * 86400000).toISOString().slice(0,10)
type Resource = 'staff' | 'jobactivity' | 'job' | 'jobmaterial'
async function read(env: ServiceM8Env, resource: Resource, filter: string): Promise<RecordRow[]> {
  if (!env.SERVICEM8_API_KEY) throw new Error('api_key_not_configured')
  const rows: RecordRow[] = []
  let cursor = '-1'
  for (let page = 0; page < 5; page++) {
    const params = new URLSearchParams({ $filter: filter, cursor })
    const started = Date.now()
    let response: Response
    try { response = await fetch('https://api.servicem8.com/api_1.0/' + resource + '.json?' + params, {
      method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'X-API-Key': env.SERVICEM8_API_KEY, Accept: 'application/json' },
    })
    } catch (e) {
      const kind = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network'
      console.warn('dispatch upstream failure', { resource, kind, elapsed: Date.now() - started })
      throw new Error('servicem8_' + resource + '_' + kind)
    }
    console.info('dispatch upstream response', {resource, status:response.status, elapsed:Date.now()-started})
    if (!response.ok) throw new Error('servicem8_' + resource + '_' + response.status)
    let data: unknown
    try { data = await response.json() } catch { throw new Error('servicem8_' + resource + '_invalid_json') }
    if (!Array.isArray(data) || data.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error('invalid_response')
    rows.push(...data)
    const next = response.headers.get('x-next-cursor')
    if (!next) return rows
    if (!uuidPattern.test(next) || next === cursor) throw new Error('invalid_cursor')
    cursor = next
  }
  throw new Error('pagination_limit')
}
export function netPence(lines: RecordRow[]): number | null {
  if (!lines.length) return null
  let total = 0
  const seen = new Set<string>()
  for (const line of lines) {
    if (!validId(line.uuid)) return null
    const id = str(line.uuid)
    if (seen.has(id)) continue
    seen.add(id)
    const price = num(line.price), quantity = num(line.quantity)
    if (price === null || quantity === null) return null
    total += Math.round(price * quantity * 100)
  }
  return Number.isSafeInteger(total) ? total : null
}
const location = (lat: unknown, lng: unknown) => {
  const y = num(lat), x = num(lng)
  return y !== null && x !== null && Math.abs(y) <= 90 && Math.abs(x) <= 180 && (y !== 0 || x !== 0) ? {lat:y,lng:x} : null
}
export async function dispatchData(env: ServiceM8Env, start: string, end: string) {
  if (!safeDate(start) || !safeDate(end) || end < start || end > shift(start,30))
    return {ok:false as const,status:400,code:'invalid_date_range'}
  try {
    const [staff, activities] = await Promise.all([
      read(env,'staff','active eq 1').then(rows => ({rows, error: null as string | null})).catch((e: unknown) => ({rows: [] as RecordRow[], error: e instanceof Error ? e.message : 'staff_unavailable'})),
      read(env,'jobactivity',"active eq 1 and start_date lt '" + shift(end,1) + " 00:00:00' and end_date gt '" + start + " 00:00:00' and activity_was_scheduled eq 1").then(rows=>({rows,error:null as string|null})).catch((e:unknown)=>({rows:[] as RecordRow[],error:e instanceof Error?e.message:'schedule_unavailable'})),
    ])
    const selected = activities.rows.filter(a => validId(a.uuid) && validId(a.job_uuid) && validId(a.staff_uuid) && str(a.start_date) && str(a.end_date))
    const ids = [...new Set(selected.map(a => str(a.job_uuid)))]
    // Prevent unexpected provider load; the user can narrow the range.
    const limitedIds = ids.slice(0,20)
    const jobErrors: string[] = []
    const jobs = []
    for (const id of limitedIds) {
      let job: RecordRow|undefined
      try { const rows = await read(env,'job',"active eq 1 and uuid eq '" + id + "'"); job=rows.find(j=>j.uuid===id) } catch { jobErrors.push(id); continue }
      if (!job) { jobErrors.push(id); continue }
      if (!['Work Order','Completed'].includes(str(job.status))) continue
      let value: number | null = null
      try {
        value = netPence(await read(env,'jobmaterial',"active eq 1 and job_uuid eq '" + id + "'"))
      } catch { /* unavailable billing is unknown, not zero */ }
      jobs.push({
        id, number: str(job.generated_job_id), status:str(job.status),
        address:str(job.job_address).slice(0,250), area:str(job.geo_city),
        point:Number(job.geo_is_valid)===1?location(job.lat,job.lng):null, valuePence:value,
        title:str(job.job_description).split('\n')[0].slice(0,100),
        completionDay:str(job.completion_date).slice(0,10),
        scheduledEndDay:str(job.job_is_scheduled_until_stamp).slice(0,10),
        invoiceDay:str(job.invoice_date).slice(0,10),
      })
    }
    const jobIds = new Set(jobs.map(j => j.id))
    return {ok:true as const,data:{
      checkedAt:new Date().toISOString(),
      staffError: staff.error,
      scheduleError: activities.error,
      billingIncomplete: ids.length>limitedIds.length || jobErrors.length>0 || jobs.some(j=>j.valuePence===null),
      missingJobCount:ids.length-limitedIds.length+jobErrors.length,
      staff: [...staff.rows.filter(s => validId(s.uuid) && (Number(s.hide_from_schedule)!==1 || selected.some(a=>a.staff_uuid===s.uuid))).map(s => ({
        id:str(s.uuid), name:[str(s.first),str(s.last)].filter(Boolean).join(' ') || 'Unnamed staff',
        point:location(s.lat,s.lng),
        locationAt:str(s.geo_timestamp), status:str(s.status_message).slice(0,100),
        navigatingTo:str(s.navigating_to_job_uuid),
      })), ...[...new Set(selected.map(a=>str(a.staff_uuid)))].filter(id=>!staff.rows.some(s=>s.uuid===id)).map((id,i)=>({id,name:'Engineer '+(i+1),point:null,locationAt:'',status:'Staff details unavailable'}))],
      activities:[...new Map(selected.filter(a=>jobIds.has(str(a.job_uuid)) || !limitedIds.includes(str(a.job_uuid)) || jobErrors.includes(str(a.job_uuid))).map(a=>[str(a.uuid),{id:str(a.uuid),jobId:str(a.job_uuid),staffId:str(a.staff_uuid),start:str(a.start_date),end:str(a.end_date)}])).values()],
      jobs,
    }}
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    return {ok:false as const,status:502,code:/^(servicem8_[a-z]+_(?:[0-9]+|timeout|network|invalid_json)|api_key_not_configured|pagination_limit|invalid_cursor|invalid_response)$/.test(message)?message:'servicem8_unavailable'}
  }
}
