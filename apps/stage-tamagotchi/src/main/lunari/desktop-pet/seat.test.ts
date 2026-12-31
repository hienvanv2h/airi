import { describe, expect, it } from 'vitest'

import { alongEdge, coversOf, findSeat, hasRoomOver } from './seat'

const area = { x: 0, y: 0, width: 1536, height: 816 }
const sitter = { headroom: 150, halfWidth: 45 }

function window(id: number, x: number, y: number, width = 600, height = 400, maximized = false) {
  return { id, bounds: { x, y, width, height }, maximized }
}

describe('findSeat', () => {
  const at = { x: 400, top: 280, bottom: 420 }

  it('sits her on the edge that crosses her', () => {
    expect(findSeat([window(1, 200, 300)], at, sitter, area)).toEqual({ id: 1, offset: 200 })
    // Over her, or under her soles.
    expect(findSeat([window(1, 200, 270)], at, sitter, area)).toBeUndefined()
    expect(findSeat([window(1, 200, 430)], at, sitter, area)).toBeUndefined()
  })

  it('needs room over the window, which a maximized one never has', () => {
    expect(findSeat([window(1, 200, 140)], { x: 400, top: 100, bottom: 240 }, sitter, area)).toBeUndefined()
    expect(findSeat([window(1, 200, 160)], { x: 400, top: 100, bottom: 240 }, sitter, area)).toBeDefined()
    expect(findSeat([window(1, 200, 300, 600, 400, true)], at, sitter, area)).toBeUndefined()
    expect(hasRoomOver(810, sitter, area)).toBe(false)
  })

  it('puts her at the end of the edge when she hangs a little past it, and nowhere when she is beside it', () => {
    expect(findSeat([window(1, 420, 300)], at, sitter, area)).toEqual({ id: 1, offset: 45 })
    expect(findSeat([window(1, 500, 300)], at, sitter, area)).toBeUndefined()
    expect(findSeat([window(1, 360, 300, 80)], at, sitter, area)).toBeUndefined()
  })

  it('takes no edge that lies under another window', () => {
    const behind = window(2, 200, 300)
    expect(findSeat([window(1, 100, 200), behind], at, sitter, area)).toBeUndefined()
    // In front of it, but beside her.
    expect(findSeat([window(1, 460, 200), behind], at, sitter, area)).toEqual({ id: 2, offset: 200 })
    // Of two edges that cross her the front one counts.
    expect(findSeat([window(1, 100, 380), behind], at, sitter, area)?.id).toBe(1)
  })
})

describe('coversOf', () => {
  it('counts only the windows in front of hers', () => {
    const [front, hers, back] = [window(1, 100, 200), window(2, 200, 300), window(3, 0, 0, 1500, 800)]
    expect(coversOf([front, hers, back], 2, 400, 300, sitter)).toEqual([front])
    expect(coversOf([back, front, hers], 2, 400, 300, sitter)).toEqual([back, front])
    expect(coversOf([hers, front, back], 2, 400, 300, sitter)).toEqual([])
    // Beside her, and a window that is gone.
    expect(coversOf([window(1, 450, 200), hers], 2, 400, 300, sitter)).toEqual([])
    expect(coversOf([front], 2, 400, 300, sitter)).toEqual([])
  })
})

describe('alongEdge', () => {
  it('keeps all of her on the window', () => {
    expect([alongEdge(600, 300, sitter), alongEdge(320, 300, sitter), alongEdge(600, 10, sitter), alongEdge(80, 40, sitter)]).toEqual([300, 275, 45, undefined])
  })
})
