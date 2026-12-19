import assert from 'node:assert/strict'
import test from 'node:test'
import { adjustment, decision, personalize, shifted } from '../src/astraV3.ts'

const f = [8, 4, 8, 0.2], t = [5, 3, 4, 0.1]
test('reference role and order change the sign', () => {
  const { points } = adjustment([f, t, f, t], 0)
  assert(points > 0 && points <= 10)
  assert.equal(adjustment([f, t, t, f], 0).points, -points)
  assert.equal(adjustment([f, t, f, t], 1).points, -points)
  assert.equal(adjustment([t, f, f, t], 1).points, points)
  assert.equal(adjustment([t, t, f, t], 1).points, 0)
  assert.equal(adjustment([null, t, f, t], 0).points, 0)
  assert.equal(adjustment([f, t, f, t]).points, 0)
})
test('silent and incomplete recordings fall back to High', () => {
  const z = new Float32Array(64000)
  const ranges = [[0,1],[1,2],[2,3],[3,4]]
  assert.deepEqual(personalize(z, ranges, 0).signals, [])
  assert.equal(personalize(z, ranges.slice(2)).points, 0)
  for (let i=0; i<z.length; i++) z[i] = 0.4*Math.sin(2*Math.PI*(Math.floor(i/16000)%2 ? 130 : 200)*i/16000)
  assert(personalize(z, ranges, 0).points > 0)
  assert.equal(personalize(z, [[0,.2],...ranges.slice(1)], 0).points, 0)
})
test('only consistent nonneutral comparisons decide', () => {
  assert.equal(decision(70,45),'A')
  assert.equal(decision(42,54),'B')
  assert.equal(decision(50,40),'tie')
  assert.equal(decision(46,45),'flip')
  assert.equal(shifted(98,6),100)
  assert.equal(shifted(1,-6),0)
  assert.throws(() => shifted(50,40))
})
