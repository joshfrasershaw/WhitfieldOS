import { parseSocialPosts, seedSocialPosts } from './socialSchedule'
import type { SocialPost } from './socialSchedule'

/**
 * Persistence boundary for the social media scheduler.
 *
 * The UI talks only to this interface, never to storage directly. Today the
 * implementation is localStorage (seeded from the current schedule), so edits
 * stay in the browser that made them. The planned next step is a Cloudflare
 * D1-backed Worker API (e.g. GET/PUT /api/social/posts) so the whole team
 * sees the same schedule and edits made in WhitfieldOS are the source of
 * truth Muse schedules from. Swapping implementations should not require
 * UI changes — provide another SocialScheduleRepository and export it below.
 */
export interface SocialScheduleRepository {
  load(): SocialPost[]
  save(posts: SocialPost[]): boolean
  reset(): SocialPost[]
}

export const socialScheduleKey = 'whitfieldos.social.schedule.v3'

export const localSocialScheduleRepository: SocialScheduleRepository = {
  load() {
    try {
      const parsed = parseSocialPosts(
        JSON.parse(localStorage.getItem(socialScheduleKey) || 'null'),
      )
      return parsed ?? seedSocialPosts
    } catch {
      return seedSocialPosts
    }
  },
  save(posts) {
    try {
      localStorage.setItem(socialScheduleKey, JSON.stringify(posts))
      return true
    } catch {
      return false
    }
  },
  reset() {
    try {
      localStorage.removeItem(socialScheduleKey)
    } catch {
      // Storage unavailable; the seed is still returned for this session.
    }
    return seedSocialPosts
  },
}

export const socialScheduleRepository: SocialScheduleRepository =
  localSocialScheduleRepository
