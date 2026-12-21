import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  TriangleAlert,
  ScanLine,
  Package,
  Download,
  Printer,
  ArrowLeft,
  Plus,
  Search,
  Flashlight,
} from 'lucide-react'
import {
  BarcodeFormat,
  BinaryBitmap,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
  QRCodeWriter,
} from '@zxing/library'
import { newRapidScanGate, observeRapidBarcode } from './rapidScan'
import type { RapidScanGate } from './rapidScan'
import { ScanBeep } from './scanBeep'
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
type Screen =
  'discrepancies' | 'home' | 'scan' | 'rapid' | 'products' | 'edit' | 'matches'
type Draft = {
  name: string
  quantity: string
  cost: string
  sale: string
  supplier: string
  category: string
  colour: string
  size: string
  brand: string
  packQuantity: string
  minStock: string
  maxStock: string
}
const initialDraft: Draft = {
  name: '',
  quantity: '',
  cost: '',
  sale: '',
  supplier: '',
  category: '',
  colour: '',
  size: '',
  brand: '',
  packQuantity: '',
  minStock: '',
  maxStock: '',
}
const money = (n: number | null) =>
  n === null
    ? '—'
    : new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP',
      }).format(n)

async function api<T>(query = '', data?: Record<string, unknown>): Promise<T> {
  const response = await fetch(
    '/api/inventory' + query,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          cache: 'no-store',
        }
      : { cache: 'no-store' },
  )
  const payload = await response.json().catch(() => ({}))
  if (!response.ok)
    throw new Error(
      payload.error || 'Inventory is unavailable. Please try again.',
    )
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

// Start at a word boundary, then allow separators to be omitted (WD-40, 300 ml).
function searchWords(value: string) {
  return (
    value
      .normalize('NFKD')
      .toLowerCase()
      .replace(/\p{M}/gu, '')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}
function rankedMatches(list: Product[], query: string) {
  if (!query.trim()) return list
  const trimmed = query.trim()
  // A three-digit stocktake search can identify a WFS suffix unambiguously
  // until numbers repeat above 999. Keep exact supplier codes as candidates.
  if (/^\d{3}$/.test(trimmed)) {
    const direct = list.filter(
      (p) => p.sku.toUpperCase().endsWith(trimmed) || p.code.trim() === trimmed,
    )
    if (direct.length) {
      return direct.sort(
        (a, b) =>
          Number(b.code.trim() === trimmed) -
            Number(a.code.trim() === trimmed) || compareSku(a, b),
      )
    }
  }
  const terms = searchWords(query)
  if (!terms.length) return []
  const compact = terms.join('')
  return list
    .map((p) => {
      const fields = [
        p.name,
        p.code,
        p.sku,
        p.brand,
        p.category,
        p.colour,
        p.size,
        p.supplier,
        p.pack_quantity,
      ].map((value) => searchWords(String(value ?? '')))
      const words = fields.flat()
      const starts = fields.flatMap((field) =>
        field.map((_, i) => field.slice(i).join('')),
      )
      const full = fields.map((field) => field.join(''))
      if (full.includes(compact)) return { p, score: 100 }
      if (starts.some((value) => value.startsWith(compact)))
        return { p, score: 80 }
      // Match fragments inside model numbers without matching oil inside boiler.
      const modelMatch = (part: string) =>
        part.length >= 4 &&
        /\d/.test(part) &&
        words.some((word) => /[a-z]/.test(word) && word.includes(part))
      if (modelMatch(compact)) return { p, score: 60 }
      let score = 0
      for (const term of terms) {
        if (words.includes(term)) score += 4
        else if (modelMatch(term)) score += 3
        else if (starts.some((value) => value.startsWith(term))) score += 2
        else if (
          terms.length === 1 &&
          /^\d+$/.test(term) &&
          full.slice(1, 3).some((id) => id.includes(term))
        )
          score++
        else return { p, score: 0 }
      }
      return { p, score: score / terms.length }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
    .map((r) => r.p)
}
function compareSku(a: Product, b: Product) {
  return a.sku.localeCompare(b.sku, 'en-GB', { numeric: true })
}

function estimateStockByWeight(
  unit: string,
  total: string,
  tare: string,
  totalUnit: string,
) {
  const one = Number(unit)
  const gross = Number(total)
  const container = tare.trim() === '' ? 0 : Number(tare)
  if (
    !unit.trim() ||
    !total.trim() ||
    !Number.isFinite(one) ||
    !Number.isFinite(gross) ||
    !Number.isFinite(container) ||
    one <= 0 ||
    gross < 0 ||
    container < 0 ||
    container > gross
  )
    return null
  const estimate = ((gross - container) * (totalUnit === 'kg' ? 1000 : 1)) / one
  const quantity = Math.round(estimate)
  return Number.isSafeInteger(quantity) && quantity <= 2147483647
    ? quantity
    : null
}

function WeightCalculator({
  busy,
  action,
  onUse,
  onCancel,
}: {
  busy: boolean
  action: Action
  onUse: (quantity: number) => void
  onCancel: () => void
}) {
  const [unit, setUnit] = useState('')
  const [total, setTotal] = useState('')
  const [tare, setTare] = useState('')
  const [totalUnit, setTotalUnit] = useState('g')
  const quantity = estimateStockByWeight(unit, total, tare, totalUnit)
  const invalid =
    quantity === null ||
    ((action === 'add' || action === 'remove') && quantity === 0)
  return (
    <div
      id="inventory-weight"
      style={{
        display: 'grid',
        gap: 12,
        padding: 14,
        border: '1px solid var(--theme-line, #dce3e7)',
        borderRadius: 12,
      }}
    >
      <h3 style={{ margin: 0 }}>Weight calculator</h3>
      <label>
        Weight of one item (g)
        <input
          type="text"
          inputMode="decimal"
          placeholder="e.g. 12.5"
          value={unit}
          disabled={busy}
          onChange={(e) => setUnit(e.target.value)}
        />
      </label>
      <div className="inventory-actions" aria-label="Total weight unit">
        {(['g', 'kg'] as const).map((u) => (
          <button
            key={u}
            type="button"
            disabled={busy}
            aria-pressed={totalUnit === u}
            onClick={() => {
              if (totalUnit === u) return
              setTotal('')
              setTare('')
              setTotalUnit(u)
            }}
          >
            {u === 'g' ? 'Grams (g)' : 'Kilograms (kg)'}
          </button>
        ))}
      </div>
      <label>
        Total weight ({totalUnit})
        <input
          type="text"
          inputMode="decimal"
          placeholder={totalUnit === 'g' ? 'e.g. 1250' : 'e.g. 1.25'}
          value={total}
          disabled={busy}
          onChange={(e) => setTotal(e.target.value)}
        />
      </label>
      <label>
        Empty container weight ({totalUnit}, optional)
        <input
          type="text"
          inputMode="decimal"
          placeholder="0 if scales are tared"
          value={tare}
          disabled={busy}
          onChange={(e) => setTare(e.target.value)}
        />
      </label>
      <output
        aria-live="polite"
        style={{ textAlign: 'center', fontWeight: 700 }}
      >
        <small style={{ display: 'block' }}>Estimated quantity</small>
        <span style={{ fontSize: 40, fontVariantNumeric: 'tabular-nums' }}>
          {quantity === null ? '—' : quantity}
        </span>
      </output>
      <small>
        Rounded to the nearest whole stocked item or pack. Use the same type of
        item throughout.
      </small>
      {unit.trim() && total.trim() && quantity === null && (
        <small role="alert">
          Enter valid weights. Container weight must be no greater than total
          weight.
        </small>
      )}
      <button
        type="button"
        className="inventory-primary"
        disabled={busy || invalid}
        onClick={() => {
          if (quantity !== null && !invalid) onUse(quantity)
        }}
      >
        Use calculated quantity
      </button>
      <button
        type="button"
        className="inventory-back"
        disabled={busy}
        onClick={onCancel}
      >
        Cancel
      </button>
    </div>
  )
}

function Camera({
  onCode,
  getTorchPreference,
  setTorchPreference,
  rapidGate,
  canAcceptCode,
}: {
  onCode: (value: string) => void | Promise<void>
  getTorchPreference: () => boolean
  setTorchPreference: (value: boolean) => void
  rapidGate?: { current: RapidScanGate }
  canAcceptCode?: () => boolean
}) {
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
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      })
      setTorchPreference(next)
      if (trackRef.current === track) setTorchOn(next)
    } catch {
      if (trackRef.current === track)
        setTorchError('Torch could not be changed on this camera.')
    } finally {
      setTorchBusy(false)
    }
  }
  useEffect(() => {
    let stream: MediaStream | undefined
    let ended = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const reader = new MultiFormatReader()
    function stop() {
      ended = true
      if (timer) clearTimeout(timer)
      if (
        trackRef.current &&
        stream?.getVideoTracks().includes(trackRef.current)
      )
        trackRef.current = null
      stream?.getTracks().forEach((track) => track.stop())
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !ctx) throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        if (ended) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        const v = video.current
        if (!v) {
          stop()
          return
        }
        v.srcObject = stream
        await v.play()
        if (ended) return
        const track = stream.getVideoTracks()[0]
        if (track) {
          trackRef.current = track
          const capabilities = track.getCapabilities?.() as
            | (MediaTrackCapabilities & { torch?: boolean | boolean[] })
            | undefined
          const supported =
            capabilities?.torch === true ||
            (Array.isArray(capabilities?.torch) &&
              capabilities.torch.includes(true))
          setTorchAvailable(supported)
          if (supported && getTorchPreference()) {
            try {
              await track.applyConstraints({
                advanced: [{ torch: true } as MediaTrackConstraintSet],
              })
              if (!ended) setTorchOn(true)
            } catch {
              if (!ended)
                setTorchError('Torch could not be restored on this camera.')
            }
          }
        }
        if (ended) return
        async function scan() {
          if (ended || !v || !ctx) return
          if (v.readyState >= 2 && v.videoWidth) {
            const w = Math.min(960, v.videoWidth)
            const h = Math.round((v.videoHeight * w) / v.videoWidth)
            canvas.width = w
            canvas.height = h
            ctx.drawImage(v, 0, 0, w, h)
            const rgba = ctx.getImageData(0, 0, w, h).data
            const pixels = new Uint8ClampedArray(w * h)
            for (let i = 0; i < pixels.length; i++)
              pixels[i] =
                (rgba[i * 4] + 2 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 4
            let code: string | null = null
            try {
              const result = reader.decode(
                new BinaryBitmap(
                  new HybridBinarizer(new RGBLuminanceSource(pixels, w, h)),
                ),
              )
              code = result.getText()
            } catch {
              /* No readable barcode in this frame. */
            }
            if (rapidGate) {
              // Keep the camera stream open and wait for the server before
              // accepting another label. The gate survives new-product forms.
              if (
                (!canAcceptCode || canAcceptCode()) &&
                observeRapidBarcode(
                  rapidGate.current,
                  code,
                  performance.now(),
                ) &&
                code
              ) {
                await onCode(code)
              }
            } else if (code) {
              stop()
              void onCode(code)
              return
            }
          }
          if (!ended) timer = setTimeout(() => void scan(), 220)
        }
        void scan()
      } catch {
        if (!ended)
          setError(
            'Camera unavailable. Allow camera access or enter the part number below.',
          )
        stream?.getTracks().forEach((track) => track.stop())
      }
    }
    void start()
    return stop
  }, [onCode, getTorchPreference, rapidGate, canAcceptCode])
  return (
    <div className="inventory-camera">
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        aria-label="Barcode camera preview"
      />
      {!error && <div className="inventory-target" aria-hidden="true" />}
      {!error && (
        <button
          type="button"
          aria-label={torchOn ? 'Turn torch off' : 'Turn torch on'}
          aria-pressed={torchOn}
          disabled={!torchAvailable || torchBusy}
          onClick={() => void toggleTorch()}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 2,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            minHeight: 44,
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid rgba(255,255,255,.5)',
            background: torchOn ? '#71b0ff' : 'rgba(0,0,0,.7)',
            color: torchOn ? '#142c46' : 'white',
            fontWeight: 600,
          }}
        >
          <Flashlight size={18} />
          {torchAvailable
            ? torchOn
              ? 'Torch on'
              : 'Torch off'
            : 'Torch unavailable'}
        </button>
      )}
      {torchError && !error && (
        <p
          role="status"
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            margin: 8,
            fontSize: 13,
          }}
        >
          {torchError}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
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
    return '"' + text.replaceAll('"', '""') + '"'
  }
  const rows = [
    [
      'SKU',
      'Barcode / part number',
      'Product',
      'Brand',
      'Category',
      'Colour',
      'Size',
      'Units per pack',
      'Quantity',
      'Minimum stock',
      'Maximum stock',
      'Suggested reorder',
      'Cost ex VAT',
      'Sale ex VAT',
      'Supplier',
      'Last updated',
      'Updated by',
    ],
    ...list.map((p) => [
      p.sku,
      p.code,
      p.name,
      p.brand,
      p.category,
      p.colour,
      p.size,
      p.pack_quantity,
      p.quantity,
      p.min_stock,
      p.max_stock,
      p.min_stock != null && p.max_stock != null && p.quantity < p.min_stock
        ? p.max_stock - p.quantity
        : '',
      p.cost_price,
      p.sale_price,
      p.supplier,
      p.updated_at,
      p.updated_by,
    ]),
  ]
  download(
    'Whitfield-inventory.csv',
    '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  )
}
function exportLabels(list: Product[]) {
  const escape = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c] || c,
    )
  const writer = new QRCodeWriter()
  const labels = list
    .map((p) => {
      const matrix = writer.encode(
        p.sku,
        BarcodeFormat.QR_CODE,
        0,
        0,
        new Map(),
      )
      const w = matrix.getWidth(),
        h = matrix.getHeight()
      let path = ''
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (matrix.get(x, y)) path += 'M' + x + ' ' + y + 'h1v1h-1z'
      return (
        '<article><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
        w +
        ' ' +
        h +
        '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="' +
        path +
        '"/></svg><strong>' +
        escape(p.sku) +
        '</strong><span>' +
        escape(
          [
            p.brand && !p.name.toLowerCase().startsWith(p.brand.toLowerCase())
              ? p.brand
              : '',
            p.name,
            p.colour,
            p.size,
            p.pack_quantity == null ? '' : p.pack_quantity + ' per pack',
          ]
            .filter(Boolean)
            .join(' · '),
        ) +
        '</span></article>'
      )
    })
    .join('')
  download(
    'Whitfield-SKU-labels.html',
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Whitfield SKU labels</title><style>body{font:12px Arial;display:grid;grid-template-columns:repeat(auto-fill,minmax(45mm,1fr));gap:3mm}article{border:1px dashed #aaa;min-height:34mm;text-align:center;padding:2mm;break-inside:avoid}svg{display:block;width:24mm;height:24mm;margin:auto}strong,span{display:block;overflow-wrap:anywhere}@media print{body{margin:0}}</style><body>' +
      labels +
      '</body></html>',
    'text/html;charset=utf-8',
  )
}
type ScanTone = 'success' | 'attention'

function useScanFeedback() {
  const audio = useRef<ScanBeep | null>(null)
  const sequence = useRef(0)
  const repeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const cancelRepeat = useCallback(() => {
    if (repeatTimer.current !== null) clearTimeout(repeatTimer.current)
    repeatTimer.current = null
    return ++sequence.current
  }, [])
  useEffect(
    () => () => {
      cancelRepeat()
      audio.current?.dispose()
      audio.current = null
    },
    [cancelRepeat],
  )
  const testBeep = useCallback(() => {
    const run = cancelRepeat()
    // Recreate the player within this explicit gesture. If the camera or
    // an iOS audio interruption left its old player inactive, re-prime it.
    audio.current?.dispose()
    const sound = new ScanBeep()
    audio.current = sound
    void sound.unlock().then((played) => {
      if (sequence.current === run) setAudioBlocked(!played)
    })
  }, [cancelRepeat])
  const scanFeedback = useCallback(
    (kind: ScanTone = 'success') => {
      const run = cancelRepeat()
      const sound = audio.current
      // Keep the original, activated scanner sound unchanged on iOS. Attention
      // warnings use two chirps rather than manipulating media playbackRate.
      if (sound) {
        void sound.play().then((played) => {
          if (sequence.current !== run) return
          setAudioBlocked(!played)
          if (played && kind === 'attention') {
            repeatTimer.current = setTimeout(() => {
              repeatTimer.current = null
              if (sequence.current !== run) return
              void sound.play().then((secondPlayed) => {
                if (sequence.current === run) setAudioBlocked(!secondPlayed)
              })
            }, 260)
          }
        })
      } else {
        setAudioBlocked(true)
      }
      try {
        navigator.vibrate?.(kind === 'success' ? 80 : [50, 70, 50])
      } catch {
        // Haptics are optional.
      }
    },
    [cancelRepeat],
  )
  return { testBeep, scanFeedback, audioBlocked }
}

function ScanSoundControls({
  testBeep,
  audioBlocked,
  busy,
}: {
  testBeep: () => void
  audioBlocked: boolean
  busy: boolean
}) {
  return (
    <>
      <div className="inventory-actions">
        <button type="button" onClick={testBeep} disabled={busy}>
          Test beep
        </button>
      </div>
      {audioBlocked && (
        <p role="status" className="inventory-error">
          Scan sound unavailable. Tap Test beep and check your media volume.
        </p>
      )}
    </>
  )
}

export default function Inventory() {
  const [reorderOnly, setReorderOnly] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'reorder',
  )
  const [screen, setScreen] = useState<Screen>(() =>
    new URLSearchParams(window.location.search).get('view') === 'discrepancies'
      ? 'discrepancies'
      : new URLSearchParams(window.location.search).get('view') === 'reorder'
        ? 'products'
        : 'home',
  )
  const [origin, setOrigin] = useState<'scan' | 'products'>('scan')
  const [code, setCode] = useState('')
  const [product, setProduct] = useState<Product | null>(null)
  const [action, setAction] = useState<Action>('create')
  const [draft, setDraft] = useState<Draft>(initialDraft)
  const [tally, setTally] = useState(false)
  const [tallyCount, setTallyCount] = useState(0)
  const [weightOpen, setWeightOpen] = useState(false)
  const [list, setList] = useState<Product[]>([])
  const [matches, setMatches] = useState<Product[]>([])
  const [matchQuery, setMatchQuery] = useState('')
  const [exactMatch, setExactMatch] = useState(false)
  const [bestMatchId, setBestMatchId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'reorder',
  )
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [lastSaved, setLastSaved] = useState<Product | null>(null)
  const torchPreference = useRef(false)
  const getTorchPreference = useCallback(() => torchPreference.current, [])
  const setTorchPreference = useCallback((value: boolean) => {
    torchPreference.current = value
  }, [])
  const [cameraKey, setCameraKey] = useState(0)
  const requestBusy = useRef(false)
  const [rapidMode, setRapidMode] = useState(false)
  const [rapidPaused, setRapidPaused] = useState(false)
  const [rapidTotal, setRapidTotal] = useState(0)
  const rapidGate = useRef(newRapidScanGate())
  const rapidBlocked = useRef(false)
  const { testBeep, scanFeedback, audioBlocked } = useScanFeedback()
  const canAcceptRapidCode = useCallback(
    () => !requestBusy.current && !rapidBlocked.current,
    [],
  )
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') !== 'reorder')
      return
    let active = true
    void products()
      .then((p) => {
        if (active) setList(p)
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : 'Unable to load products.')
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [])
  const setField = (field: keyof Draft, value: string) =>
    setDraft((d) => ({ ...d, [field]: value }))
  const selectProduct = useCallback(
    (
      p: Product | null,
      identifier: string,
      from: 'scan' | 'products',
      manualName = '',
    ) => {
      setProduct(p)
      setCode(identifier)
      setOrigin(from)
      setAction(p ? 'count' : 'create')
      setTally(false)
      setWeightOpen(false)
      setDraft(
        p
          ? {
              name: p.name,
              quantity: String(p.quantity),
              cost: p.cost_price === null ? '' : String(p.cost_price),
              sale: p.sale_price === null ? '' : String(p.sale_price),
              supplier: p.supplier || '',
              category: p.category || '',
              colour: p.colour || '',
              size: p.size || '',
              brand: p.brand || '',
              packQuantity:
                p.pack_quantity == null ? '' : String(p.pack_quantity),
              minStock: p.min_stock == null ? '' : String(p.min_stock),
              maxStock: p.max_stock == null ? '' : String(p.max_stock),
            }
          : { ...initialDraft, name: manualName },
      )
      setScreen('edit')
    },
    [],
  )
  const lookup = useCallback(
    async (value: string, manual = false) => {
      if (requestBusy.current) return
      const identifier = value.trim()
      if (!identifier || identifier.length > 128) {
        if (!manual) scanFeedback('attention')
        setError('Enter a valid barcode or part number.')
        return
      }
      requestBusy.current = true
      setBusy(true)
      setError('')
      setNotice('')
      try {
        const result = await api<{ product: Product | null }>(
          '?code=' + encodeURIComponent(identifier),
        )
        if (manual) {
          const all = await products()
          const ranked = rankedMatches(all, identifier)
          const exact = result.product
          // A unique three-digit SKU suffix can open directly in stocktake.
          // Preserve the choice screen if another SKU or exact supplier code matches.
          if (
            /^\d{3}$/.test(identifier) &&
            ranked.length === 1 &&
            ranked[0].sku.endsWith(identifier) &&
            (!exact || exact.id === ranked[0].id)
          ) {
            selectProduct(ranked[0], ranked[0].code, 'scan')
            return
          }
          setBestMatchId(exact?.id ?? ranked[0]?.id ?? null)
          setMatches(
            (exact
              ? [exact, ...ranked.filter((p) => p.id !== exact.id)]
              : ranked
            ).sort(compareSku),
          )
          setExactMatch(Boolean(exact))
          setMatchQuery(identifier)
          setCode(identifier)
          setScreen('matches')
        } else {
          scanFeedback(result.product ? 'success' : 'attention')
          selectProduct(result.product, identifier, 'scan')
        }
      } catch (e) {
        if (!manual) scanFeedback('attention')
        setError(e instanceof Error ? e.message : 'Lookup failed.')
        setCameraKey((k) => k + 1)
      } finally {
        requestBusy.current = false
        setBusy(false)
      }
    },
    [selectProduct, scanFeedback],
  )
  async function openProducts() {
    setScreen('products')
    setBusy(true)
    setError('')
    try {
      setList(await products())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load products.')
    } finally {
      setBusy(false)
    }
  }
  function startScan() {
    setRapidMode(false)
    setCode('')
    setMatches([])
    setMatchQuery('')
    setError('')
    setScreen('scan')
    setCameraKey((k) => k + 1)
  }
  function openScanner() {
    testBeep()
    startScan()
  }
  function resumeRapid() {
    rapidBlocked.current = false
    setRapidPaused(false)
    setError('')
    setCode('')
    setScreen('rapid')
  }
  function startRapid() {
    rapidGate.current = newRapidScanGate()
    setRapidMode(true)
    setRapidTotal(0)
    setNotice('')
    setLastSaved(null)
    // A short ready/test beep activates native media audio on mobile.
    testBeep()
    resumeRapid()
  }
  const rapidAdd = useCallback(
    async (value: string) => {
      if (!canAcceptRapidCode()) return
      const identifier = value.trim()
      if (!identifier || identifier.length > 128) {
        rapidBlocked.current = true
        setRapidPaused(true)
        scanFeedback('attention')
        setError('Invalid barcode. No stock added.')
        return
      }
      // Manual barcode entry uses the same guard so the camera cannot count it
      // again if the item is still in view.
      rapidGate.current.held = identifier.toUpperCase()
      rapidGate.current.clearSince = null
      requestBusy.current = true
      setBusy(true)
      setError('')
      let saving = false
      try {
        const { product: found } = await api<{ product: Product | null }>(
          '?code=' + encodeURIComponent(identifier),
        )
        if (!found) {
          // Unknown codes use a distinct attention sound, then prompt to add.
          scanFeedback('attention')
          selectProduct(null, identifier, 'scan')
          setDraft((d) => ({ ...d, quantity: '1' }))
          return
        }
        saving = true
        const { product: saved } = await api<{ product: Product }>('', {
          action: 'add',
          id: found.id,
          version: found.version,
          quantity: 1,
        })
        setLastSaved(saved)
        setRapidTotal((total) => total + 1)
        setNotice(saved.name + ' · +1 added · ' + saved.quantity + ' in stock')
        setCode('')
        scanFeedback()
      } catch (e) {
        rapidBlocked.current = true
        setRapidPaused(true)
        scanFeedback('attention')
        const message =
          e instanceof Error ? e.message : 'Inventory unavailable.'
        setError(
          saving
            ? 'Save not confirmed for ' +
                identifier +
                '. Check its stock before scanning it again. ' +
                message
            : 'Lookup failed for ' +
                identifier +
                '. No stock added. ' +
                message,
        )
      } finally {
        requestBusy.current = false
        setBusy(false)
      }
    },
    [canAcceptRapidCode, scanFeedback, selectProduct],
  )
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set())
  const [rowError, setRowError] = useState('')
  async function flagDiscrepancy(product: Product | null, inline = false) {
    if (!product || requestBusy.current) return
    requestBusy.current = true
    setBusy(true)
    setError('')
    setRowError('')
    setNotice('')
    try {
      const { issue } = await api<{ issue: { duplicate?: boolean } }>('', {
        action: 'flag',
        id: product.id,
        version: product.version,
      })
      setFlagged((prev) => new Set(prev).add(product.id))
      setNotice(
        [product.name, product.size].filter(Boolean).join(' ') +
          (issue.duplicate ? ' already flagged' : ' flagged for recount') +
          ' · Stock unchanged',
      )
      setLastSaved(null)
      if (inline) return
      if (origin === 'scan') startScan()
      else setScreen('products')
    } catch (e) {
      if (inline) setRowError(product.id)
      setError(e instanceof Error ? e.message : 'Could not flag product.')
    } finally {
      requestBusy.current = false
      setBusy(false)
    }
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
      setNotice(
        result.product.name +
          ' · +1 added · ' +
          result.product.quantity +
          ' in stock',
      )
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
      const result = await api<{ product: Product | null }>(
        '?code=' + encodeURIComponent(lastSaved.sku),
      )
      if (!result.product || result.product.id !== lastSaved.id)
        throw new Error('The last saved product could not be found.')
      selectProduct(result.product, result.product.code, 'scan')
      setAction('details')
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to open the last saved product.',
      )
    } finally {
      requestBusy.current = false
      setBusy(false)
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (requestBusy.current || tally || weightOpen) return
    const payload: Record<string, unknown> = { action }
    if (product) {
      payload.id = product.id
      payload.version = product.version
    }
    if (action === 'create') payload.code = code
    if (action !== 'details') {
      const q = Number(draft.quantity)
      if (
        !draft.quantity.trim() ||
        !Number.isSafeInteger(q) ||
        q < 0 ||
        (['add', 'remove'].includes(action) && q === 0)
      ) {
        setError('Enter a valid stock quantity.')
        return
      }
      payload.quantity = q
    }
    if (action === 'create' || action === 'details') {
      payload.name = draft.name.trim()
      payload.supplier = draft.supplier.trim() || null
      payload.category = draft.category.trim() || null
      payload.colour = draft.colour.trim() || null
      payload.size = draft.size.trim() || null
      payload.brand = draft.brand.trim() || null
      const packQuantity =
        draft.packQuantity.trim() === '' ? null : Number(draft.packQuantity)
      if (
        packQuantity !== null &&
        (!Number.isSafeInteger(packQuantity) ||
          packQuantity < 1 ||
          packQuantity > 2147483647)
      ) {
        setError(
          'Enter a positive whole number for units per pack, or leave blank.',
        )
        return
      }
      payload.pack_quantity = packQuantity
      const min = draft.minStock.trim() === '' ? null : Number(draft.minStock)
      const max = draft.maxStock.trim() === '' ? null : Number(draft.maxStock)
      if (
        (min === null) !== (max === null) ||
        (min !== null &&
          max !== null &&
          (!Number.isSafeInteger(min) ||
            !Number.isSafeInteger(max) ||
            min < 0 ||
            max < min ||
            max > 2147483647))
      ) {
        setError(
          'Enter both minimum and maximum stock levels, with maximum at least minimum, or leave both blank.',
        )
        return
      }
      payload.min_stock = min
      payload.max_stock = max
      payload.cost_price = draft.cost === '' ? null : Number(draft.cost)
      payload.sale_price = draft.sale === '' ? null : Number(draft.sale)
    }
    requestBusy.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api<{ product: Product }>('', payload)
      setLastSaved(result.product)
      setNotice(
        result.product.name +
          ' saved · ' +
          result.product.quantity +
          ' in stock',
      )
      if (origin === 'products') await openProducts()
      else if (rapidMode && action === 'create') {
        setRapidTotal((total) => total + result.product.quantity)
        scanFeedback()
        resumeRapid()
      } else startScan()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.')
    } finally {
      requestBusy.current = false
      setBusy(false)
    }
  }
  function shortcuts(p: Product, from: 'scan' | 'products') {
    return (
      <div className="stock-shortcuts">
        <button
          type="button"
          className="inventory-back"
          disabled={busy}
          onClick={() => selectProduct(p, p.code, from)}
        >
          Edit
        </button>
        <button
          type="button"
          className="inventory-back"
          disabled={busy || flagged.has(p.id)}
          onClick={() => void flagDiscrepancy(p, true)}
        >
          {flagged.has(p.id) ? 'Flagged ✓' : 'Discrepancy'}
        </button>
        {rowError === p.id && error && <small role="alert">{error}</small>}
      </div>
    )
  }
  const visible = rankedMatches(list, search)
    .filter(
      (p) =>
        !reorderOnly ||
        (p.min_stock != null &&
          p.max_stock != null &&
          p.quantity < p.min_stock),
    )
    .sort(compareSku)
  return (
    <section className="inventory-workspace">
      <header className="inventory-header">
        {screen !== 'home' && (
          <button
            type="button"
            className="inventory-back"
            disabled={busy}
            onClick={() => {
              setError('')
              setNotice('')
              if (screen === 'discrepancies') setFlagged(new Set())
              if (screen === 'edit' && origin === 'scan') {
                if (rapidMode) resumeRapid()
                else startScan()
              } else if (screen === 'edit') setScreen('products')
              else if (screen === 'matches') startScan()
              else {
                setRapidMode(false)
                setScreen('home')
              }
            }}
          >
            <ArrowLeft size={20} /> Back
          </button>
        )}
        <h1>Inventory &amp; Purchasing</h1>
        <p>
          {screen === 'rapid'
            ? 'Continuous +1 mode'
            : screen === 'scan'
              ? 'Scan a barcode or search by product name, part number or SKU.'
              : screen === 'edit'
                ? 'Update stock and product information.'
                : screen === 'products'
                  ? 'Manage stock, suppliers and SKU labels.'
                  : 'Stock management and product records.'}
        </p>
      </header>
      {notice && screen !== 'edit' && (
        <div
          className="inventory-notice"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span role="status" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {notice}
          </span>
          {screen === 'scan' && lastSaved && (
            <button
              type="button"
              className="inventory-primary"
              disabled={busy}
              onClick={() => void editLastSaved()}
              style={{ flexShrink: 0 }}
            >
              Edit
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="inventory-error" role="alert">
          {error}
        </p>
      )}
      {screen === 'discrepancies' && <Discrepancies manage />}
      {screen === 'home' && (
        <div className="inventory-cards">
          <button onClick={openScanner}>
            <ScanLine size={30} />
            <strong>Stock take</strong>
            <span>Scan, count and update stock</span>
          </button>
          <button
            onClick={() => {
              setReorderOnly(false)
              void openProducts()
            }}
          >
            <Package size={30} />
            <strong>Product inventory</strong>
            <span>Stock, pricing, suppliers and labels</span>
          </button>
          <button
            onClick={() => {
              setNotice('')
              setScreen('discrepancies')
            }}
          >
            <TriangleAlert size={30} />
            <strong>Discrepancies</strong>
            <span>Recount flagged stock and review reconciliations</span>
          </button>
        </div>
      )}
      {screen === 'scan' && (
        <div className="inventory-panel">
          <button
            type="button"
            className="inventory-primary"
            onClick={startRapid}
            disabled={busy}
          >
            <Plus size={22} /> +1 mode
          </button>
          <ScanSoundControls
            testBeep={testBeep}
            audioBlocked={audioBlocked}
            busy={busy}
          />
          {!busy && (
            <Camera
              key={cameraKey}
              onCode={lookup}
              getTorchPreference={getTorchPreference}
              setTorchPreference={setTorchPreference}
            />
          )}
          {busy && <p role="status">Checking inventory…</p>}
          <form
            className="inventory-form"
            onSubmit={(e) => {
              e.preventDefault()
              void lookup(code, true)
            }}
          >
            <label>
              Product name, barcode or part number
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                maxLength={128}
                placeholder="e.g. A17 or grip adhesive"
                required
              />
            </label>
            <button className="inventory-primary" disabled={busy}>
              Find product
            </button>
          </form>
        </div>
      )}
      {screen === 'rapid' && (
        <div className="inventory-panel">
          <div className="inventory-actions">
            <strong>+1 mode active</strong>
            <span role="status">{rapidTotal} units added this session</span>
          </div>
          <p>
            Each recognised barcode adds one unit automatically. Move the camera
            clear before scanning another identical barcode.
          </p>
          <ScanSoundControls
            testBeep={testBeep}
            audioBlocked={audioBlocked}
            busy={busy}
          />
          {!rapidPaused && (
            <Camera
              key={cameraKey}
              onCode={rapidAdd}
              getTorchPreference={getTorchPreference}
              setTorchPreference={setTorchPreference}
              rapidGate={rapidGate}
              canAcceptCode={canAcceptRapidCode}
            />
          )}
          {busy ? (
            <p role="status">Saving scan… Hold until confirmed.</p>
          ) : rapidPaused ? (
            <button
              type="button"
              className="inventory-primary"
              onClick={resumeRapid}
            >
              Resume +1 scanning
            </button>
          ) : (
            <p role="status">Ready to scan</p>
          )}
          <form
            className="inventory-form"
            onSubmit={(e) => {
              e.preventDefault()
              void rapidAdd(code)
            }}
          >
            <label>
              Enter barcode manually
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                maxLength={128}
                required
                disabled={busy || rapidPaused}
              />
            </label>
            <button
              className="inventory-primary"
              disabled={busy || rapidPaused}
            >
              Add one
            </button>
          </form>
          <button
            type="button"
            className="inventory-back"
            disabled={busy}
            onClick={() => {
              setNotice('')
              startScan()
            }}
          >
            Exit +1 mode
          </button>
        </div>
      )}
      {screen === 'matches' && (
        <div className="inventory-panel inventory-form">
          <form
            className="inventory-form"
            onSubmit={(e) => {
              e.preventDefault()
              void lookup(code, true)
            }}
          >
            <label>
              Search inventory
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                maxLength={128}
                required
              />
            </label>
            <button className="inventory-primary" disabled={busy}>
              Search again
            </button>
          </form>
          <h2>
            {matches.length
              ? matches.length +
                (matches.length === 1 ? ' possible match' : ' possible matches')
              : 'No matches found'}
          </h2>
          {matches.map((p) => (
            <div
              key={p.id}
              style={{
                display: 'grid',
                gap: 8,
                borderTop: '1px solid var(--theme-line, #dce3e7)',
                padding: '12px 0',
              }}
            >
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {p.id === bestMatchId && (
                  <small
                    style={{
                      display: 'block',
                      color: 'var(--theme-link, #235994)',
                      fontWeight: 700,
                    }}
                  >
                    Best match
                  </small>
                )}
                <button
                  className="stock-title"
                  disabled={busy}
                  onClick={() => selectProduct(p, p.code, 'scan')}
                >
                  {p.name}
                </button>
                <small style={{ display: 'block' }}>
                  {[
                    p.brand,
                    p.colour,
                    p.size,
                    p.pack_quantity == null
                      ? ''
                      : p.pack_quantity + ' per pack',
                    p.sku,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
                <small>{p.quantity} in stock</small>
              </div>
              {shortcuts(p, 'scan')}
            </div>
          ))}
          {!exactMatch && (
            <button
              className="inventory-primary"
              disabled={busy || code.trim() !== matchQuery}
              onClick={() =>
                selectProduct(null, matchQuery, 'scan', matchQuery)
              }
            >
              Create new product
            </button>
          )}
          <button
            className="inventory-back"
            disabled={busy}
            onClick={startScan}
          >
            Return to scanner
          </button>
        </div>
      )}
      {screen === 'edit' && (
        <form className="inventory-panel inventory-form" onSubmit={save}>
          <div>
            <h2>{product?.name || 'New product'}</h2>
            <p>
              {product
                ? product.sku + ' · ' + product.quantity + ' in stock'
                : 'A unique SKU will be generated automatically.'}
            </p>
            <small>Barcode / part number: {code}</small>
            {rapidMode && !product && (
              <p role="status">
                Barcode not registered. Add this product to continue +1
                scanning. The initial stock count is one.
              </p>
            )}
            {product &&
              [
                product.brand,
                product.category,
                product.colour,
                product.size,
                product.pack_quantity == null
                  ? ''
                  : product.pack_quantity + ' per pack',
              ].some(Boolean) && (
                <p>
                  {[
                    product.brand,
                    product.category,
                    product.colour,
                    product.size,
                    product.pack_quantity == null
                      ? ''
                      : product.pack_quantity + ' per pack',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            {product &&
              product.min_stock != null &&
              product.max_stock != null && (
                <p>
                  Min / max: {product.min_stock} / {product.max_stock}
                  {product.quantity < product.min_stock && (
                    <strong style={{ color: 'var(--theme-warning, #8a5a00)' }}>
                      {' '}
                      · Order {product.max_stock - product.quantity}
                    </strong>
                  )}
                </p>
              )}
          </div>
          {product && !tally && (
            <button
              type="button"
              className="inventory-back"
              style={{
                background: 'var(--theme-warning-soft, #fff7e6)',
                borderColor: 'var(--theme-warning-line, #e2b65c)',
                color: 'var(--theme-warning, #784509)',
              }}
              disabled={busy}
              onClick={() => void flagDiscrepancy(product)}
            >
              <TriangleAlert size={18} /> Flag discrepancy
            </button>
          )}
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
          {product && !tally && (
            <div className="inventory-actions" aria-label="Stock action">
              {(
                [
                  ['count', 'Set stock count'],
                  ['add', 'Add stock'],
                  ['remove', 'Remove stock'],
                  ['details', 'Edit product & pricing'],
                ] as const
              ).map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  disabled={busy}
                  aria-pressed={action === id}
                  onClick={() => {
                    setTally(false)
                    setWeightOpen(false)
                    setAction(id)
                    setField(
                      'quantity',
                      id === 'count' ? String(product.quantity) : '',
                    )
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {(action === 'create' || action === 'details') && (
            <>
              <label>
                Product name
                <input
                  value={draft.name}
                  onChange={(e) => setField('name', e.target.value)}
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Brand (optional)
                <input
                  value={draft.brand}
                  onChange={(e) => setField('brand', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Worcester Bosch"
                />
              </label>
              <label>
                Category (optional)
                <input
                  value={draft.category}
                  onChange={(e) => setField('category', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Sealants"
                />
              </label>
              <label>
                Product colour (optional)
                <input
                  value={draft.colour}
                  onChange={(e) => setField('colour', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. White or Clear"
                />
              </label>
              <label>
                Product size / dimensions (optional)
                <input
                  value={draft.size}
                  onChange={(e) => setField('size', e.target.value)}
                  maxLength={120}
                  placeholder="e.g. 450 ml, 22 mm or 6.3 × 80 mm"
                />
              </label>
              <label>
                Units per pack (optional)
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="2147483647"
                  step="1"
                  value={draft.packQuantity}
                  onChange={(e) => setField('packQuantity', e.target.value)}
                  placeholder="e.g. 100 screws per box"
                />
              </label>
              <small>
                Stock quantity and cost are per stocked item or pack, not
                multiplied by units per pack.
              </small>
              <label>
                Cost price (£ ex VAT, optional)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.cost}
                  onChange={(e) => setField('cost', e.target.value)}
                />
              </label>
              <label>
                Selling price (£ ex VAT, optional)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.sale}
                  onChange={(e) => setField('sale', e.target.value)}
                />
              </label>
              <label>
                Supplier (optional)
                <input
                  value={draft.supplier}
                  maxLength={200}
                  onChange={(e) => setField('supplier', e.target.value)}
                />
              </label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)',
                  gap: 10,
                }}
              >
                <label>
                  Minimum stock (optional)
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="2147483647"
                    step="1"
                    value={draft.minStock}
                    onChange={(e) => setField('minStock', e.target.value)}
                    placeholder="Reorder below"
                  />
                </label>
                <label>
                  Maximum stock (optional)
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="2147483647"
                    step="1"
                    value={draft.maxStock}
                    onChange={(e) => setField('maxStock', e.target.value)}
                    placeholder="Reorder up to"
                  />
                </label>
              </div>
              <small>
                When stock falls below the minimum, Home will suggest ordering
                up to the maximum. Leave both blank to disable alerts.
              </small>
            </>
          )}
          {action !== 'details' && (
            <div style={{ display: 'grid', gap: 10 }}>
              <label htmlFor="inventory-quantity">
                {action === 'add'
                  ? 'Quantity to add'
                  : action === 'remove'
                    ? 'Quantity to remove'
                    : 'Quantity in stock (packs or individual items)'}
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                <input
                  id="inventory-quantity"
                  type="number"
                  inputMode="numeric"
                  min={action === 'add' || action === 'remove' ? 1 : 0}
                  step="1"
                  value={draft.quantity}
                  onChange={(e) => setField('quantity', e.target.value)}
                  required
                  disabled={busy || tally || weightOpen}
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
                    setWeightOpen(false)
                    setTally(!tally)
                  }}
                >
                  Click counter
                </button>
              </div>
              <button
                type="button"
                className="inventory-back"
                disabled={busy}
                aria-expanded={weightOpen}
                aria-controls="inventory-weight"
                onClick={() => {
                  setTally(false)
                  setWeightOpen(!weightOpen)
                }}
              >
                Weight calculator
              </button>
              {weightOpen && (
                <WeightCalculator
                  busy={busy}
                  action={action}
                  onUse={(quantity) => {
                    setField('quantity', String(quantity))
                    setWeightOpen(false)
                  }}
                  onCancel={() => setWeightOpen(false)}
                />
              )}
              {tally && (
                <div
                  id="inventory-tally"
                  style={{
                    display: 'grid',
                    gap: 10,
                    padding: 14,
                    border: '1px solid var(--theme-line, #dce3e7)',
                    borderRadius: 12,
                  }}
                >
                  <output
                    aria-live="polite"
                    aria-label="Counted quantity"
                    style={{
                      textAlign: 'center',
                      fontSize: 56,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {tallyCount}
                  </output>
                  <button
                    type="button"
                    className="inventory-primary"
                    style={{
                      minHeight: 108,
                      fontSize: 26,
                      touchAction: 'manipulation',
                    }}
                    disabled={busy}
                    onClick={() =>
                      setTallyCount((n) => Math.min(2147483647, n + 1))
                    }
                  >
                    +1
                  </button>
                  <div className="inventory-actions">
                    <button
                      type="button"
                      disabled={busy || tallyCount === 0}
                      onClick={() => setTallyCount((n) => Math.max(0, n - 1))}
                    >
                      Undo −1
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTally(false)}
                    >
                      Cancel
                    </button>
                  </div>
                  <button
                    type="button"
                    className="inventory-primary"
                    disabled={
                      busy ||
                      ((action === 'add' || action === 'remove') &&
                        tallyCount === 0)
                    }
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
          <button
            className="inventory-primary"
            disabled={busy || tally || weightOpen}
          >
            {busy
              ? 'Saving…'
              : origin === 'scan'
                ? 'Save & scan next'
                : 'Save changes'}
          </button>
        </form>
      )}
      {screen === 'products' && (
        <div className="inventory-panel">
          <div className="inventory-toolbar">
            <button
              className="inventory-primary"
              disabled={busy}
              onClick={openScanner}
            >
              <Plus size={18} /> Add / scan
            </button>
            <button
              disabled={busy || !list.length}
              onClick={() => exportCsv(list)}
            >
              <Download size={18} /> Download CSV
            </button>
            <button
              disabled={busy || !list.length}
              onClick={() => exportLabels(list)}
            >
              <Printer size={18} /> Download QR labels
            </button>
          </div>
          <label className="inventory-search">
            <Search size={18} />
            <input
              aria-label="Search stock"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, SKU, brand, category, colour or size"
            />
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <input
              type="checkbox"
              checked={reorderOnly}
              onChange={(e) => setReorderOnly(e.target.checked)}
            />{' '}
            Show only stock to reorder
          </label>
          {busy && !list.length ? (
            <p role="status">Loading inventory…</p>
          ) : (
            <>
              <p>{visible.length} products</p>
              <div className="inventory-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Product / SKU</th>
                      <th>Stock</th>
                      <th>Min / max</th>
                      <th>To order</th>
                      <th>Cost</th>
                      <th>Sale</th>
                      <th>Supplier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((p) => (
                      <tr key={p.id}>
                        <td data-label="Product">
                          <button
                            className="stock-title"
                            disabled={busy}
                            onClick={() => selectProduct(p, p.code, 'products')}
                          >
                            {p.name}
                          </button>
                          {[
                            p.brand,
                            p.category,
                            p.colour,
                            p.size,
                            p.pack_quantity == null
                              ? ''
                              : p.pack_quantity + ' per pack',
                          ].some(Boolean) && (
                            <small>
                              {[
                                p.brand,
                                p.category,
                                p.colour,
                                p.size,
                                p.pack_quantity == null
                                  ? ''
                                  : p.pack_quantity + ' per pack',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </small>
                          )}
                          <small>
                            {p.sku} · {p.code}
                          </small>
                          {shortcuts(p, 'products')}
                        </td>
                        <td data-label="Stock">{p.quantity}</td>
                        <td data-label="Min / max">
                          {p.min_stock == null || p.max_stock == null
                            ? '—'
                            : p.min_stock + ' / ' + p.max_stock}
                        </td>
                        <td data-label="To order">
                          {p.min_stock != null &&
                          p.max_stock != null &&
                          p.quantity < p.min_stock ? (
                            <strong
                              style={{ color: 'var(--theme-warning, #8a5a00)' }}
                            >
                              {p.max_stock - p.quantity}
                            </strong>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td data-label="Cost">{money(p.cost_price)}</td>
                        <td data-label="Sale">{money(p.sale_price)}</td>
                        <td data-label="Supplier">{p.supplier || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!visible.length && !error && (
                <p>
                  {reorderOnly
                    ? 'No products below their minimum.'
                    : 'No matching products. Start with a stock take.'}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

type Issue = {
  id: string
  product: Pick<
    Product,
    | 'id'
    | 'name'
    | 'sku'
    | 'code'
    | 'quantity'
    | 'version'
    | 'brand'
    | 'colour'
    | 'size'
  >
  flagged_by: string
  flagged_at: string
  flagged_quantity: number
  reconciled_by: string | null
  reconciled_at: string | null
  expected: number | null
  counted: number | null
  variance: number | null
}
const signed = (n: number) => (n > 0 ? '+' + n : String(n))
const when = (stamp: string) =>
  new Date(stamp).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/London',
  })
async function discrepancies(history: boolean) {
  const rows: Issue[] = []
  for (;;) {
    const { issues } = await api<{ issues: Issue[] }>(
      '?discrepancies=' +
        (history ? 'history' : 'open') +
        '&offset=' +
        rows.length,
    )
    if (!Array.isArray(issues)) throw new Error('Discrepancy list unavailable.')
    rows.push(...issues)
    if (issues.length < 200) return rows
  }
}

export function Discrepancies({
  manage = false,
  compact = false,
}: {
  manage?: boolean
  compact?: boolean
}) {
  const [history, setHistory] = useState(false)
  const [rows, setRows] = useState<Issue[] | null>(null)
  const [revision, refresh] = useState(0)
  const [selected, select] = useState<Issue | null>(null)
  const [scanning, scan] = useState(false)
  const [code, setCode] = useState('')
  const [count, setCount] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const { testBeep, scanFeedback, audioBlocked } = useScanFeedback()
  const torch = useRef(false)
  const getTorch = useCallback(() => torch.current, [])
  const setTorch = useCallback((v: boolean) => {
    torch.current = v
  }, [])
  useEffect(() => {
    let active = true
    void discrepancies(history)
      .then((list) => {
        if (active) setRows(list)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [history, revision])
  function reload() {
    setRows(null)
    setError('')
    refresh((n) => n + 1)
  }
  const lookup = useCallback(
    async (value: string, fromCamera = false) => {
      if (pending.current || !value.trim()) return
      pending.current = true
      setBusy(true)
      setError('')
      setNotice('')
      scan(false)
      setCode('')
      try {
        const { product } = await api<{ product: Product | null }>(
          '?code=' + encodeURIComponent(value.trim()),
        )
        const list = await discrepancies(false)
        setRows(list)
        const match = list.find((x) => x.product.id === product?.id)
        if (!match)
          throw new Error(
            product
              ? 'No open discrepancy for this product.'
              : 'Product not found.',
          )
        if (fromCamera) scanFeedback()
        setCount('')
        select(match)
      } catch (e) {
        if (fromCamera) scanFeedback('attention')
        setError(e instanceof Error ? e.message : 'Scan failed.')
      } finally {
        pending.current = false
        setBusy(false)
      }
    },
    [scanFeedback],
  )
  const scanLookup = useCallback(
    (value: string) => lookup(value, true),
    [lookup],
  )
  const valid = /^\d+$/.test(count) && Number(count) <= 2147483647
  async function reconcile() {
    if (!selected || !valid || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    const p = selected.product
    try {
      const { issue } = await api<{ issue: Issue }>('', {
        action: 'reconcile',
        id: p.id,
        version: p.version,
        issue: selected.id,
        quantity: Number(count),
      })
      setNotice(
        p.name +
          ' reconciled · ' +
          issue.expected +
          ' → ' +
          issue.counted +
          ' (' +
          signed(issue.variance!) +
          ')',
      )
      select(null)
      reload()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not confirm reconciliation. Refresh before retrying.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <section
      className={
        'inventory-panel inventory-form' +
        (compact
          ? ' stock-panel ' +
            (error || rows === null
              ? 'stock-unknown'
              : rows.length
                ? 'stock-attention'
                : 'stock-clear')
          : '')
      }
      aria-label="Stock discrepancies"
      style={{ margin: '12px 0', overflowWrap: 'anywhere', minWidth: 0 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <h2 style={{ fontSize: 19, margin: 0 }}>
          Stock discrepancies{rows && !history ? ' (' + rows.length + ')' : ''}
        </h2>
        {!manage && (
          <Link
            style={{ color: 'var(--theme-link, #235994)', fontWeight: 600 }}
            to="/inventory?view=discrepancies"
          >
            Manage discrepancies
          </Link>
        )}
      </div>
      {notice && (
        <div role="status" className="inventory-notice">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="inventory-error">
          {error}
        </div>
      )}
      {selected ? (
        <div className="inventory-form">
          <div>
            <strong>{selected.product.name}</strong>
            <p>
              {selected.product.sku} · {selected.product.code}
            </p>
          </div>
          <label>
            Actual quantity counted
            <input
              type="text"
              inputMode="numeric"
              placeholder="Enter total units"
              value={count}
              disabled={busy}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
          <div aria-live="polite">
            Recorded stock <strong>{selected.product.quantity}</strong> ·
            Difference{' '}
            <strong>
              {valid ? signed(Number(count) - selected.product.quantity) : '—'}
            </strong>
          </div>
          {count && !valid && (
            <span>Enter a whole number from 0 to 2,147,483,647.</span>
          )}
          <button
            className="inventory-primary"
            disabled={busy || !valid}
            onClick={() => void reconcile()}
          >
            {busy ? 'Saving…' : 'Reconcile'}
          </button>
          <button
            className="inventory-back"
            disabled={busy}
            onClick={() => {
              select(null)
              reload()
            }}
          >
            Back to list
          </button>
        </div>
      ) : scanning ? (
        <div className="inventory-form">
          <ScanSoundControls
            testBeep={testBeep}
            audioBlocked={audioBlocked}
            busy={busy}
          />
          <Camera
            onCode={scanLookup}
            getTorchPreference={getTorch}
            setTorchPreference={setTorch}
          />
          <form
            className="inventory-form"
            onSubmit={(e) => {
              e.preventDefault()
              void lookup(code)
            }}
          >
            <label>
              Barcode, part number or SKU
              <input
                required
                maxLength={128}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button className="inventory-primary">Find flagged item</button>
          </form>
          <button className="inventory-back" onClick={() => scan(false)}>
            Back to list
          </button>
        </div>
      ) : (
        <>
          {!compact && (
            <div className="inventory-actions">
              {[false, true].map((h) => (
                <button
                  key={String(h)}
                  disabled={busy}
                  aria-pressed={history === h}
                  onClick={() => {
                    setHistory(h)
                    setNotice('')
                    reload()
                  }}
                >
                  {h ? 'Reconciled' : 'Open'}
                </button>
              ))}
            </div>
          )}
          {manage && !history && (
            <button
              className="inventory-primary"
              disabled={busy}
              onClick={() => {
                testBeep()
                scan(true)
                setError('')
                setNotice('')
              }}
            >
              <ScanLine size={20} /> Scan to recount
            </button>
          )}
          {!rows && !error && <span>Loading discrepancies…</span>}
          {rows?.length === 0 && (
            <span>
              {history
                ? 'No reconciliations yet.'
                : 'No discrepancies awaiting a count.'}
            </span>
          )}
          <div style={compact ? { maxHeight: 280, overflowY: 'auto' } : {}}>
            {rows?.map(({ product: p, ...row }) => (
              <div
                key={row.id}
                style={{
                  borderTop: '1px solid var(--theme-line, #dce3e7)',
                  padding: '12px 0',
                  display: 'grid',
                  gap: 6,
                }}
              >
                <strong>{p.name}</strong>
                <span>
                  {[p.sku, p.code, p.brand, p.size, p.colour]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <small>
                  Flagged by {row.flagged_by} · {when(row.flagged_at)} ·{' '}
                  {row.flagged_quantity} recorded then
                </small>
                {row.reconciled_at ? (
                  <>
                    <strong>
                      {row.expected} → {row.counted} ({signed(row.variance!)})
                    </strong>
                    <span>
                      {row.reconciled_by}{' '}
                      {row.variance === 0
                        ? 'confirmed the count'
                        : (row.variance! > 0 ? 'added ' : 'removed ') +
                          Math.abs(row.variance!) +
                          ' units'}{' '}
                      · {when(row.reconciled_at)}
                    </span>
                  </>
                ) : (
                  <span>Current stock · {p.quantity}</span>
                )}
                {manage && !history && (
                  <button
                    className="inventory-back"
                    disabled={busy}
                    onClick={() => void lookup(p.sku)}
                  >
                    Recount
                  </button>
                )}
              </div>
            ))}
          </div>
          {(!compact || error) && (
            <button className="inventory-back" disabled={busy} onClick={reload}>
              Refresh list
            </button>
          )}
        </>
      )}
    </section>
  )
}
