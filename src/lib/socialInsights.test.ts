import { describe, expect, it } from 'vitest'
import {
  awaitingApprovalCount,
  nextScheduledPost,
  postsWithComments,
  recentSocialPosts,
  socialActionsNeeded,
  socialInsightsSnapshot,
  summariseSocialPerformance,
  topSocialPosts,
} from './socialInsights'
import { seedSocialPosts } from './socialSchedule'

describe('social insights snapshot', () => {
  it('holds the 18 Dec 2026 snapshot with follower counts', () => {
    expect(socialInsightsSnapshot.snapshotDate).toBe('2026-12-18')
    expect(socialInsightsSnapshot.facebookFollowers).toBe(1187)
    expect(socialInsightsSnapshot.instagramFollowers).toBe(23)
    expect(socialInsightsSnapshot.instagramConnected).toBe(false)
    expect(socialInsightsSnapshot.posts).toHaveLength(42)
  })

  it('aggregates post performance', () => {
    const summary = summariseSocialPerformance(socialInsightsSnapshot.posts)
    expect(summary.postCount).toBe(42)
    expect(summary.totalViews).toBe(10159)
    expect(summary.medianViews).toBe(206)
    expect(summary.meanViews).toBe(242)
    expect(summary.totalComments).toBe(4)
  })

  it('ranks top and recent posts', () => {
    expect(
      topSocialPosts(socialInsightsSnapshot.posts).map((p) => p.views),
    ).toEqual([549, 534, 520])
    const recent = recentSocialPosts(socialInsightsSnapshot.posts)
    expect(recent[0].date).toBe('2026-12-09')
    expect(recent).toHaveLength(5)
  })

  it('flags posts with comments for a reply check', () => {
    const flagged = postsWithComments(socialInsightsSnapshot.posts)
    expect(flagged).toHaveLength(3)
    expect(flagged.every((p) => p.permalink.startsWith('https://'))).toBe(true)
  })
})

describe('social actions from the schedule', () => {
  it('counts posts awaiting approval', () => {
    expect(awaitingApprovalCount(seedSocialPosts)).toBe(14)
  })

  it('finds the next scheduled post from a given day', () => {
    expect(nextScheduledPost(seedSocialPosts, '2026-12-18')?.date).toBe(
      '2026-12-19',
    )
    expect(nextScheduledPost(seedSocialPosts, '2027-02-01')).toBeNull()
  })

  it('builds the actions-needed list', () => {
    const actions = socialActionsNeeded(socialInsightsSnapshot, seedSocialPosts)
    expect(actions.filter((a) => a.kind === 'comments')).toHaveLength(3)
    expect(actions.some((a) => a.kind === 'approval')).toBe(true)
    expect(actions.some((a) => a.kind === 'instagram')).toBe(true)
    const connected = socialActionsNeeded(
      { ...socialInsightsSnapshot, instagramConnected: true, posts: [] },
      [],
    )
    expect(connected).toEqual([])
  })
})
