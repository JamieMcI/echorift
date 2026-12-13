import { describe, expect, it } from 'vitest'
import { headingFromLook, pitchFromLook, shortestDelta } from '../angles'
import { cameraQuaternion, lookVector, rotateByQuat } from '../quat'
import { applyYawOffset, deviceQuaternion, poseFromDevice } from './orientation'

describe('cameraQuaternion', () => {
  it('matches heading and pitch, including the step across north', () => {
    for (const heading of [358, 359, 0, 1, 2]) {
      const look = lookVector(cameraQuaternion(heading, 0))
      expect(headingFromLook(look)).toBeCloseTo(heading, 4)
      expect(pitchFromLook(look)).toBeCloseTo(0, 4)
    }
    const before = lookVector(cameraQuaternion(359, 0))
    const after = lookVector(cameraQuaternion(1, 0))
    const dot = before.x * after.x + before.y * after.y + before.z * after.z
    expect(dot).toBeGreaterThan(0.999)
  })

  it('keeps pitch when a yaw offset recenters', () => {
    const relative = cameraQuaternion(30, 10)
    const recentered = applyYawOffset(relative, 30)
    const look = lookVector(recentered)
    expect(headingFromLook(look)).toBeCloseTo(0, 4)
    expect(pitchFromLook(look)).toBeCloseTo(10, 4)
  })
})

describe('deviceQuaternion', () => {
  it('is north and level at the captured neutral pose', () => {
    const neutral = deviceQuaternion(20, 75, -6, 0)
    const pose = poseFromDevice(neutral, 20, 75, -6, 0, 0)
    expect(Math.abs(shortestDelta(0, pose.headingDeg))).toBeLessThan(1e-4)
    expect(pose.pitchDeg).toBeCloseTo(0, 4)
  })

  it('treats an increase in alpha as a left turn', () => {
    const neutral = deviceQuaternion(0, 90, 0, 0)
    const pose = poseFromDevice(neutral, 25, 90, 0, 0, 0)
    expect(shortestDelta(0, pose.headingDeg)).toBeLessThan(0)
  })

  it('changes when the screen rotates', () => {
    const portrait = deviceQuaternion(10, 80, 5, 0)
    const landscape = deviceQuaternion(10, 80, 5, 90)
    expect(portrait.x).not.toBeCloseTo(landscape.x, 3)
  })

  it('keeps the horizon level while a tilted phone turns', () => {
    const neutral = deviceQuaternion(15, 55, 3, 0)
    for (const alpha of [15, 70, 130, 190, 250, 320]) {
      const pose = poseFromDevice(neutral, alpha, 55, 3, 0, 0)
      const right = rotateByQuat(pose.orientation, { x: 1, y: 0, z: 0 })
      expect(Math.abs(right.y)).toBeLessThan(0.02)
      expect(Math.abs(pose.pitchDeg)).toBeLessThan(1)
    }
    const turned = poseFromDevice(neutral, 55, 55, 3, 0, 0)
    expect(shortestDelta(0, turned.headingDeg)).toBeLessThan(-20)
  })

  it('pitches up when the phone tilts toward upright', () => {
    const neutral = deviceQuaternion(20, 50, 0, 0)
    const raised = poseFromDevice(neutral, 20, 80, 0, 0, 0)
    expect(raised.pitchDeg).toBeGreaterThan(15)
    const right = rotateByQuat(raised.orientation, { x: 1, y: 0, z: 0 })
    expect(Math.abs(right.y)).toBeLessThan(0.02)
  })

  it('recenters heading without requiring the device sample to change', () => {
    const neutral = deviceQuaternion(0, 90, 0, 0)
    const turned = poseFromDevice(neutral, 40, 90, 0, 0, 0)
    const recentered = poseFromDevice(neutral, 40, 90, 0, 0, turned.rawHeadingDeg)
    expect(recentered.headingDeg).toBeCloseTo(0, 3)
    expect(recentered.pitchDeg).toBeCloseTo(turned.pitchDeg, 3)
  })
})
