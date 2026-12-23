import { LANE, clamp } from './game.js'

// Coordinates are CSS pixels. Keep the pivot at the advancing end of a
// stroke, so a long straight swipe fires once and a corner starts immediately.
export function createGestures(run, width) {
  let stroke = null

  function begin(x,y,ms) {
    const size = width()
    stroke = {
      x,y,ms,axis:'',dir:0,drag:false,lane:run.target,
      step:clamp(size*.049,14,27), span:Math.max(1,Math.min(size,530)*.235)
    }
  }
  function cancel() { stroke = null }

  function move(x,y,ms) {
    const s = stroke
    if (!s) return
    const dx=x-s.x, dy=y-s.y
    const ax=Math.abs(dx), ay=Math.abs(dy)
    const horizontal=s.axis==='x'
    const forward=(horizontal?dx:dy)*s.dir
    const cross=horizontal?ay:ax
    const age=ms-s.ms

    if (s.axis) {
      // Normal diagonal drift belongs to the current stroke. A new axis
      // must clearly dominate, while reversing requires extra travel.
      // A drag can change horizontal direction without becoming a lane swipe.
      if ((forward>0 || s.drag) && cross<=Math.abs(forward)*1.32) {
        if (!dx && !dy) return
        s.x=x; s.y=y; s.ms=ms
      } else if (cross>=s.step && cross>Math.abs(forward)*1.32) {
        if (age<=190 || cross/age>=.2) {
          fire(horizontal?'y':'x')
          return
        }
        s.x=x; s.y=y; s.ms=ms
      } else if (!s.drag && -forward>=s.step*1.35 && -forward>=cross) {
        if (age<=155 || -forward/age>=.26) fire(s.axis)
        else { s.x=x; s.y=y; s.ms=ms }
        return
      }
    } else {
      if (Math.max(ax,ay)<s.step) return
      if (ax<=ay || age<180 || run.canTurn) {
        fire(ax>ay?'x':'y')
        return
      }
      s.axis='x'; s.dir=Math.sign(dx); s.drag=true
      s.origin=s.x
      s.x=x; s.y=y; s.ms=ms
    }
    if (s.drag) run.drag(s.lane+(x-s.origin)/s.span*LANE)

    function fire(axis) {
      s.axis=axis
      s.dir=Math.sign(axis==='x'?dx:dy)
      s.drag=false
      s.x=x; s.y=y; s.ms=ms
      if (axis==='x') run.move(s.dir)
      else run.act(s.dir<0?'jump':'slide')
    }
  }

  function end(x,y,ms) {
    move(x,y,ms)
    cancel()
  }
  return { begin,move,end,cancel }
}
