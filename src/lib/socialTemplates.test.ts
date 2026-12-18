import { describe, expect, it } from 'vitest'
import { seedSocialPosts } from './socialSchedule'
import { socialImages } from './socialImages'
import {
  defaultTimeForDate,
  nextFreeDate,
  postFromTemplate,
  socialTemplates,
} from './socialTemplates'

describe('approved social templates', () => {
  it('covers the agreed post types, each complete and ready to use', () => {
    expect(socialTemplates.map((t) => t.id)).toEqual([
      'google-review',
      'checkatrade-review',
      'boiler-servicing',
      'meet-the-team',
      'join-the-team',
      'worcester-4000',
      'family-run-local',
      'merry-christmas',
    ])
    const imageKeys = new Set(socialImages.map((image) => image.key))
    for (const template of socialTemplates) {
      expect(imageKeys.has(template.imageKey)).toBe(true)
      expect(template.title.trim()).not.toBe('')
      expect(template.description.trim()).not.toBe('')
      expect(template.caption.trim()).not.toBe('')
      expect(template.pillar.trim()).not.toBe('')
    }
  })

  it('carries the live review counts and no heat-pump content', () => {
    for (const template of socialTemplates) {
      const text =
        `${template.title} ${template.description} ${template.caption}`.toLowerCase()
      expect(text).not.toContain('heat pump')
      expect(text).not.toContain('heat-pump')
    }
    const reviews = socialTemplates.filter((t) => t.pillar === 'Review')
    expect(reviews).toHaveLength(2)
    for (const template of reviews) {
      expect(template.caption).toContain('9.9/10 on Checkatrade (325 reviews)')
      expect(template.caption).toContain('4.7/5 on Google (282 reviews)')
      expect(template.description.toLowerCase()).toContain('swap')
    }
  })

  it('creates awaiting-approval posts at 9am or earlier', () => {
    // 2026-12-21 is a Monday, 2026-12-26 a Saturday, 2026-12-27 a Sunday.
    expect(defaultTimeForDate('2026-12-21')).toBe('07:30')
    expect(defaultTimeForDate('2026-12-26')).toBe('09:00')
    expect(defaultTimeForDate('2026-12-27')).toBe('09:00')

    const post = postFromTemplate(socialTemplates[0], '2027-01-18', 99)
    expect(post).toMatchObject({
      id: 99,
      date: '2027-01-18',
      time: '07:30',
      status: 'ready',
      title: socialTemplates[0].title,
      caption: socialTemplates[0].caption,
      imageKey: socialTemplates[0].imageKey,
    })
  })

  it('finds the next free day for the Add button', () => {
    // Seed runs 18 Dec 2026 – 15 Jan 2027; 1 Jan is the first free day
    // (Christmas closure), so the Add button lands there from 18 Dec.
    expect(nextFreeDate(seedSocialPosts, new Date(2026, 11, 18))).toBe(
      '2027-01-01',
    )
    expect(nextFreeDate([], new Date(2026, 11, 18))).toBe('2026-12-19')
  })
})
