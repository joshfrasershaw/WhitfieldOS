import { describe, expect, it } from 'vitest'
import {
  deleteSocialPost,
  groupSocialPosts,
  nextSocialPostId,
  parseSocialPosts,
  seedSocialPosts,
  upsertSocialPost,
} from './socialSchedule'
import { socialImages, socialImageSrc } from './socialImages'

describe('social schedule seed', () => {
  it('contains the full run with a photo on every post', () => {
    expect(seedSocialPosts).toHaveLength(27)
    expect(seedSocialPosts.every((p) => p.imageKey)).toBe(true)
    expect(seedSocialPosts.filter((p) => p.status === 'ready')).toHaveLength(11)
    expect(
      seedSocialPosts.filter((p) => p.status === 'scheduled'),
    ).toHaveLength(15)
    expect(seedSocialPosts.filter((p) => p.status === 'posted')).toHaveLength(1)
  })

  it('uses boiler servicing on 26 Dec and never offers the withdrawn photo', () => {
    const boxingDay = seedSocialPosts.find((p) => p.date === '2026-12-26')
    expect(boxingDay).toMatchObject({
      time: '09:00',
      title: 'Boiler servicing',
      pillar: 'Service',
      status: 'scheduled',
      imageKey: '03-boiler-servicing',
    })
    expect(boxingDay?.caption).toContain('CENTRAL HEATING SERVICING')
    expect(
      seedSocialPosts.some((p) => p.imageKey === '12-local-and-reliable'),
    ).toBe(false)
    expect(socialImages.some((i) => i.key === '12-local-and-reliable')).toBe(
      false,
    )
    expect(socialImageSrc('12-local-and-reliable')).toBeNull()
  })

  it('has no invented closure posts and reflects the Facebook reshuffle', () => {
    // Whitfield closes 22 Dec and reopens 4 Jan: no New Year or 3 Jan tip
    // posts and no emergency-cover claims. Christmas Day is a simple
    // approved Merry Christmas post only.
    for (const date of ['2027-01-01', '2027-01-03']) {
      expect(seedSocialPosts.some((p) => p.date === date)).toBe(false)
    }
    for (const post of seedSocialPosts) {
      expect(`${post.title} ${post.caption} ${post.notes ?? ''}`).not.toMatch(
        /emergency cover|Happy New Year/i,
      )
    }
    const on = (date: string) => seedSocialPosts.find((p) => p.date === date)
    expect(on('2026-12-25')).toMatchObject({
      time: '09:00',
      title: 'Merry Christmas',
      status: 'scheduled',
      caption: 'Merry Christmas from all of us at Whitfield 🎄',
      imageKey: '15-christmas-team',
    })
    expect(on('2026-12-20')).toMatchObject({
      time: '09:00',
      title: 'Boiler servicing',
      status: 'scheduled',
    })
    expect(on('2026-12-22')).toMatchObject({
      time: '07:30',
      title: 'Meet the team',
      status: 'scheduled',
    })
    expect(on('2026-12-23')).toMatchObject({
      time: '07:30',
      title: 'Join the team',
      status: 'scheduled',
    })
    expect(on('2026-12-31')).toMatchObject({
      time: '07:30',
      title: 'Checkatrade review — faultless service',
      status: 'scheduled',
    })
    expect(on('2027-01-08')).toMatchObject({
      title: 'Meet the team',
      status: 'ready',
    })
    expect(on('2027-01-14')).toMatchObject({
      title: 'Checkatrade review — faultless service',
      status: 'ready',
    })
  })

  it('embeds every registered image as a data URI', () => {
    for (const image of socialImages) {
      expect(socialImageSrc(image.key)).toMatch(/^data:image\/jpeg;base64,/)
    }
    expect(socialImageSrc(null)).toBeNull()
    expect(socialImageSrc('no-such-image')).toBeNull()
  })

  it('keeps unposted posts at 9am or earlier with no heat-pump content', () => {
    for (const post of seedSocialPosts.filter((p) => p.status !== 'posted')) {
      expect(post.time <= '09:00').toBe(true)
    }
    for (const post of seedSocialPosts) {
      expect(`${post.title} ${post.caption}`.toLowerCase()).not.toContain(
        'heat pump',
      )
      expect(`${post.title} ${post.caption}`.toLowerCase()).not.toContain(
        'heat-pump',
      )
    }
  })
})

describe('social schedule grouping and editing', () => {
  it('groups awaiting approval first, then scheduled, then posted, in date order', () => {
    const groups = groupSocialPosts(seedSocialPosts)
    expect(groups.map((g) => g.label)).toEqual([
      'Awaiting approval',
      'Scheduled',
      'Posted',
    ])
    expect(groups[0].posts[0].date).toBe('2027-01-05')
    const dates = groups[1].posts.map((p) => `${p.date}T${p.time}`)
    expect(dates).toEqual([...dates].sort())
  })

  it('upserts, adds and deletes posts without mutating the original list', () => {
    const edited = { ...seedSocialPosts[0], title: 'Changed' }
    const updated = upsertSocialPost(seedSocialPosts, edited)
    expect(updated.find((p) => p.id === edited.id)?.title).toBe('Changed')
    expect(seedSocialPosts[0].title).not.toBe('Changed')

    const added = upsertSocialPost(updated, {
      ...edited,
      id: nextSocialPostId(updated),
      title: 'New post',
    })
    expect(added).toHaveLength(28)
    expect(deleteSocialPost(added, edited.id)).toHaveLength(27)
  })

  it('rejects malformed stored data so the seed can take over', () => {
    expect(parseSocialPosts(null)).toBeNull()
    expect(parseSocialPosts([{ id: 'x' }])).toBeNull()
    expect(parseSocialPosts(seedSocialPosts)).toHaveLength(27)
  })
})
