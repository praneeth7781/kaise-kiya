import React, { useEffect, useRef, useState } from 'react'
import { Eraser, LoaderCircle, PenLine, Send, Trash2, Undo2 } from 'lucide-react'
import { useCopy } from './copy.js'
import { extractLines } from './paper.js'

const ink = '#18181b'
const penWidth = 3.2
const eraserWidth = 26

function drawStroke(context, stroke, scale = 1) {
  const { points, erase } = stroke
  context.save()
  context.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  context.strokeStyle = ink
  context.fillStyle = ink
  context.lineWidth = (erase ? eraserWidth : penWidth) * scale
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (points.length === 1) {
    context.beginPath()
    context.arc(points[0][0] * scale, points[0][1] * scale, context.lineWidth / 2, 0, Math.PI * 2)
    context.fill()
  } else {
    context.beginPath()
    context.moveTo(points[0][0] * scale, points[0][1] * scale)
    // Curves through the midpoints keep fast finger strokes smooth.
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i]
      const [nx, ny] = points[i + 1]
      context.quadraticCurveTo(x * scale, y * scale, (x + nx) / 2 * scale, (y + ny) / 2 * scale)
    }
    const [lx, ly] = points.at(-1)
    context.lineTo(lx * scale, ly * scale)
    context.stroke()
  }
  context.restore()
}

// A JPEG of the strokes on white, at most 1200 pixels wide, for the server's photo reader.
export function boardImage(strokes, width, height) {
  const scale = Math.min(2, 1200 / width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  const layer = document.createElement('canvas')
  layer.width = canvas.width
  layer.height = canvas.height
  const strokesLayer = layer.getContext('2d')
  for (const stroke of strokes) drawStroke(strokesLayer, stroke, scale)
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(layer, 0, 0)
  return canvas.toDataURL('image/jpeg', .82)
}

// The child draws their working with a finger or pencil. Checking reads the
// written sums from the drawing and sends them as the child's answer.
export function Whiteboard({ submit, disabled }) {
  const ui = useCopy()
  const canvas = useRef(null)
  const strokes = useRef([])
  const current = useRef(null)
  const request = useRef(null)
  const [count, setCount] = useState(0)
  const [erasing, setErasing] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')

  function redraw() {
    const element = canvas.current
    if (!element) return
    const ratio = window.devicePixelRatio || 1
    const { width, height } = element.getBoundingClientRect()
    if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
    }
    const context = element.getContext('2d')
    context.clearRect(0, 0, element.width, element.height)
    for (const stroke of strokes.current) drawStroke(context, stroke, ratio)
  }

  useEffect(() => {
    redraw()
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas.current)
    return () => {
      observer.disconnect()
      request.current?.abort()
    }
  }, [])

  function point(event) {
    const box = canvas.current.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }
  function down(event) {
    if (disabled || reading || event.button > 0) return
    event.preventDefault()
    try { canvas.current.setPointerCapture(event.pointerId) } catch {}
    current.current = { id: event.pointerId, stroke: { erase: erasing, points: [point(event)] } }
    strokes.current.push(current.current.stroke)
    setError('')
    redraw()
  }
  function move(event) {
    if (current.current?.id !== event.pointerId) return
    const coalesced = event.nativeEvent.getCoalescedEvents?.()
    const events = coalesced?.length ? coalesced : [event]
    for (const each of events) current.current.stroke.points.push(point(each))
    redraw()
  }
  function up(event) {
    if (current.current?.id !== event.pointerId) return
    current.current = null
    setCount(strokes.current.length)
  }

  function undo() {
    strokes.current.pop()
    setCount(strokes.current.length)
    redraw()
  }
  function clear() {
    strokes.current = []
    setCount(0)
    setError('')
    redraw()
  }

  async function check() {
    const { width, height } = canvas.current.getBoundingClientRect()
    const image = boardImage(strokes.current, width, height)
    const controller = new AbortController()
    request.current = controller
    setReading(true)
    setError('')
    try {
      const lines = (await extractLines('photo', { image }, controller.signal)).filter(line => /\d/.test(line))
      if (!lines.length) return setError(ui.boardEmpty)
      clear()
      submit(lines.join('\n'))
    } catch (failure) {
      if (!controller.signal.aborted) setError(ui.boardFailed)
    } finally {
      if (request.current === controller) {
        request.current = null
        setReading(false)
      }
    }
  }

  const drawn = strokes.current.some(stroke => !stroke.erase)
  return <section className="whiteboard" aria-label={ui.boardLabel} data-count={count}>
    <div className="board-tools">
      <div className="board-mode" role="group" aria-label={ui.boardLabel}>
        <button aria-pressed={!erasing} onClick={() => setErasing(false)} aria-label={ui.boardPen}><PenLine size={18} /></button>
        <button aria-pressed={erasing} onClick={() => setErasing(true)} aria-label={ui.boardEraser}><Eraser size={18} /></button>
      </div>
      <span className="board-hint">{ui.boardHint}</span>
      <button className="board-icon" onClick={undo} disabled={!count || reading} aria-label={ui.boardUndo}><Undo2 size={18} /></button>
      <button className="board-icon" onClick={clear} disabled={!count || reading} aria-label={ui.boardClear}><Trash2 size={17} /></button>
    </div>
    <canvas ref={canvas} className={erasing ? 'erasing' : undefined} aria-label={ui.boardLabel} role="img"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button primary board-send" onClick={check} disabled={!drawn || reading || disabled}>
      {reading ? <LoaderCircle size={18} className="spin" /> : <Send size={17} />}
      {reading ? ui.boardReading : ui.boardSend}
    </button>
  </section>
}
