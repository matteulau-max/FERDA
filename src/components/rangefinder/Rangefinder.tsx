import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRangefinder } from '../../hooks/useRangefinder'
import { slopeAdjustedYards } from '../../lib/rangefinder'
import { href, useTournamentRoute } from '../../lib/paths'
import './rangefinder.css'
import { GolfGps } from './GolfGps'

const signed = (n: number, digits = 1) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(digits)

type FinderProps = { onClose: () => void; context?: string; holeGps?: { yards: number | null; target: string }; startRef?: React.Ref<HTMLButtonElement> }

export function Rangefinder({ onClose, context, holeGps, startRef }: FinderProps) {
  const rf = useRangefinder()
  const [pageGps, setGps] = useState<{ yards: number | null; target: string }>({ yards: null, target: '' })
  const gps = holeGps ?? pageGps
  const [settings, setSettings] = useState(false)
  const [zoom, setZoom] = useState(1)
  const onDistanceChange = useCallback((yards: number | null, target: string) => setGps(old => old.yards === yards && old.target === target ? old : { yards, target }), [])
  useEffect(() => { rf.changeYardage(gps.yards === null ? '' : gps.yards.toFixed(1)) }, [gps.yards, gps.target])
  const reading = gps.yards !== null && (rf.captured || rf.ready) ? rf.shown : null
  const adjusted = reading ? slopeAdjustedYards(reading.yards, reading.feet) : null
  function toggleView() {
    if (rf.hasCamera || rf.hasMotion) {
      if (rf.hasCamera) void rf.toggleCamera()
      if (rf.hasMotion) void rf.toggleMotion()
    } else {
      // Request motion within the user gesture, before camera's asynchronous permission flow.
      void rf.toggleMotion(); void rf.toggleCamera()
    }
  }
  let hint = holeGps ? 'Waiting for accurate GPS yardage to this green.' : 'Enable GPS, then start the camera.'
  if (gps.yards !== null) hint = gps.yards > 400 ? 'Move within 400 yd for a slope estimate.' : !rf.hasCamera || !rf.hasMotion ? 'Start the camera to measure slope.' : rf.status

  if (holeGps) return <section className="slope-map-panel" aria-label="Slope camera" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <header><strong>Slope camera</strong><button onClick={onClose} autoFocus aria-label="Close slope camera">Close</button></header>
    <div className="slope-live-preview">
      <video ref={rf.video} autoPlay muted playsInline aria-label="Live rear camera preview" />
      {rf.cameraReady && <span aria-hidden="true">＋</span>}
      <small>Aim at ground level at the green’s center</small>
    </div>
    <div className="slope-reading">
      <div><strong>{adjusted === null ? '—' : Math.round(adjusted)} yd</strong><small>{rf.captured ? 'Held' : 'Plays like'}{rf.angle !== null && ` · ${signed(rf.angle)}°`}</small></div>
      <button disabled={!rf.captured && (!rf.ready || gps.yards === null)} onClick={rf.capture}>{rf.captured ? 'Resume' : 'Hold'}</button>
    </div>
    {adjusted === null && <p role="status">{!rf.cameraReady || !rf.hasMotion ? rf.notice : hint}</p>}
    <button ref={startRef} hidden={rf.hasCamera && rf.hasMotion} disabled={rf.cameraBusy || rf.motionBusy} onClick={() => {
      if (!rf.hasMotion) void rf.toggleMotion()
      if (!rf.hasCamera) void rf.toggleCamera()
    }}>Enable camera &amp; motion</button>
  </section>

  return <div className="rf rf-simple">
    <header className="rf-header"><div><p className="rf-eyebrow">FERDA</p><h1>{holeGps ? 'Slope camera' : 'Rangefinder'}</h1>{context && <p className="rf-context">{context}</p>}</div><button className="rf-close" onClick={onClose} autoFocus aria-label="Close rangefinder">Close</button></header>
    <div className="rf-content">
      {!holeGps && <GolfGps onDistanceChange={onDistanceChange} />}
      <section className="rf-viewer" aria-label="Slope camera">
        <video ref={rf.video} style={{ transform: `scale(${zoom})`, transformOrigin: '50% 50%' }} autoPlay muted playsInline aria-label="Live rear camera preview" />
        {!rf.cameraReady && <div className="rf-empty"><strong>Sight the green</strong><span>Start camera to measure slope</span></div>}
        <div className="rf-aim">Aim at the middle of the green · ground level</div>
        {rf.cameraReady && <div className="rf-reticle" aria-hidden="true"><i /><b /><span /></div>}
        <div className="rf-view-status"><span role="status">{hint}</span>{rf.angle !== null && <span>Live {signed(rf.angle, 2)}°</span>}</div>
      </section>
      <div className="rf-zoom" role="group" aria-label="Digital aiming zoom">
        <span>Digital zoom</span>{[1, 2, 4].map(value => <button key={value} aria-pressed={zoom === value} onClick={() => { setZoom(value); if (rf.captured) rf.capture() }}>{value}×</button>)}
      </div>
      {holeGps && <p role="status">{rf.notice}</p>}
      <button ref={startRef} className="rf-primary rf-start" disabled={rf.cameraBusy || rf.motionBusy} onClick={toggleView}>{rf.cameraBusy || rf.motionBusy ? 'Requesting access…' : rf.hasCamera || rf.hasMotion ? 'Pause camera' : 'Start camera & slope'}</button>
      <section className="rf-result" aria-label="Slope-adjusted distance">
        <div className="rf-result-top"><span>SLOPE-ADJUSTED MIDDLE</span><span>{rf.captured ? 'Held reading' : 'Live estimate'}</span></div>
        <div className="rf-number">{adjusted === null ? '—' : Math.round(adjusted)}<span>yd</span></div>
        <p>{reading ? `${signed(reading.feet, 1)} ft elevation · ${Math.round(reading.yards)} yd actual` : hint}</p>
        <button disabled={!rf.captured && (!rf.ready || gps.yards === null)} onClick={rf.capture}>{rf.captured ? 'Resume live reading' : 'Hold reading'}</button>
      </section>
      <section className="rf-settings">
        <button className="rf-text-button" aria-expanded={settings} aria-controls="rf-settings-panel" onClick={() => setSettings(!settings)}>Settings & help <span>{settings ? '−' : '+'}</span></button>
        {settings && <div id="rf-settings-panel">
          <p role="status">{rf.notice}</p>
          <p>Live camera angle: {rf.angle === null ? 'unavailable' : `${signed(rf.angle, 2)}°`}. Negative angles point below horizontal. {rf.captured ? `Held angle: ${signed(rf.captured.angle, 2)}°. Resume live reading before aiming at another target.` : 'Hold still for a fresh slope estimate.'}</p>
          <p>Digital zoom enlarges the center of the preview for aiming; it adds no optical detail and does not change the measured angle. Aim at ground level at the mapped middle, using the center crosshair.</p>
          <div className="rf-inputs"><label htmlFor="rf-height"><span>Camera height<small>Lens above the ground</small></span><span className="rf-input-unit"><input id="rf-height" type="number" inputMode="decimal" min="0" max="10" step="0.1" value={rf.height} onChange={e => rf.changeHeight(e.target.value)} /><span>ft</span></span></label></div>
          <p>Horizontal is determined automatically from your phone’s orientation sensors using gravity. No manual calibration is needed. Hold the phone upright and steady before holding a reading.</p>
          <p>Select each hole manually. GPS updates while Ferda is open. After switching apps, enable GPS and camera again.</p>
          <p>For slope, aim at the middle of the green at ground level—not the flag if it is elsewhere. Front/back follow your approach through the mapped middle.</p>
          <p>The adjusted distance is an experimental estimate using an ideal 45° projectile model. It does not account for club trajectory, ball lift or drag, wind, or roll. Camera, phone GPS, and mapping accuracy need field testing.</p>
          <p>Compare middle yardage with TheGrint or 18Birdies from the same spot. Test elevation on measured level ground first. Positions and camera data stay on your phone; camera height is saved in this browser.</p>
          <p>Map data: © OpenStreetMap contributors via OpenGolfAPI, ODbL 1.0. Bundled maps cover Dyker Beach, Patriot Hills, Marine Park, and La Tourette. Find another course loads available GPS maps from OpenGolfAPI.</p>
        </div>}
      </section>
    </div>
  </div>
}

export function RangefinderDialog(props: FinderProps) {
  return <Rangefinder {...props} />
}

export function RangefinderPage() {
  const navigate = useNavigate()
  const { base } = useTournamentRoute()
  return <Rangefinder onClose={() => navigate(href(base))} />
}
