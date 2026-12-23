import { describe, expect, it } from 'vitest'
import { googleButtonWidth } from './googleButtonWidth'
describe('googleButtonWidth', () => {
  it('fits narrow login cards', () => {
    // viewport 320/360/390 minus page px-3 and card p-5
    expect(googleButtonWidth(320 - 24 - 40)).toBe(256)
    expect(googleButtonWidth(360 - 24 - 40)).toBe(296)
    expect(googleButtonWidth(390 - 24 - 40)).toBe(320)
  })
})
