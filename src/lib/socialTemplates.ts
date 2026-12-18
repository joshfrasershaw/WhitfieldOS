import { socialCaptions } from './socialSchedule'
import type { SocialPlatforms, SocialPost } from './socialSchedule'

/**
 * Approved post templates for the Social Media tab.
 *
 * Each template is a complete, ready-to-schedule post — image, caption,
 * platforms — so office staff never have to hunt for separate images and
 * captions. Drag a template onto a calendar day (or use its Add button)
 * and the new post opens in the editor prefilled, awaiting approval.
 *
 * To add a newly approved template:
 *   1. Put its image in public/social/, run
 *      `node scripts/social-image-data.mjs` to embed it, and add it to
 *      `socialImages` in socialImages.ts.
 *   2. If it needs a new caption, add the agreed text to the captions
 *      in socialSchedule.ts and export it via `socialCaptions`.
 *   3. Add one entry to `socialTemplates` below.
 * The tests in socialTemplates.test.ts check every template's image
 * exists, its caption is present, and no heat-pump content creeps in.
 */
export interface SocialTemplate {
  id: string
  title: string
  description: string
  pillar: string
  platforms: SocialPlatforms
  imageKey: string
  caption: string
  notes: string | null
}

const reviewSwapNote =
  'Swap in the latest five-star review graphic using the photo picker before approving. The caption stays the same.'

export const socialTemplates: SocialTemplate[] = [
  {
    id: 'google-review',
    title: 'Google review',
    description:
      'Five-star Google review graphic with the customer reviews caption. Swap the graphic for the newest review — the caption stays the same.',
    pillar: 'Review',
    platforms: 'both',
    imageKey: '01-google-review-diane-b',
    caption: socialCaptions.review,
    notes: reviewSwapNote,
  },
  {
    id: 'checkatrade-review',
    title: 'Checkatrade review',
    description:
      'Verified Checkatrade review graphic with the customer reviews caption. Swap the graphic for the newest review — the caption stays the same.',
    pillar: 'Review',
    platforms: 'both',
    imageKey: '04-checkatrade-review',
    caption: socialCaptions.review,
    notes: reviewSwapNote,
  },
  {
    id: 'boiler-servicing',
    title: 'Boiler servicing',
    description:
      'Central heating servicing graphic and caption — gas, oil and LPG systems.',
    pillar: 'Service',
    platforms: 'both',
    imageKey: '03-boiler-servicing',
    caption: socialCaptions.servicing,
    notes: null,
  },
  {
    id: 'meet-the-team',
    title: 'Meet the team',
    description: 'Team photo with the Meet Whitfield Plumbing caption.',
    pillar: 'People',
    platforms: 'facebook',
    imageKey: '02-meet-the-team',
    caption: socialCaptions.meet,
    notes: null,
  },
  {
    id: 'join-the-team',
    title: 'Join the team',
    description:
      'Recruitment graphic with the Join the Whitfield Team caption.',
    pillar: 'Recruitment',
    platforms: 'facebook',
    imageKey: '10-join-the-team',
    caption: socialCaptions.join,
    notes: null,
  },
  {
    id: 'worcester-4000',
    title: 'Worcester 4000 boiler installation',
    description:
      'Worcester 4000 graphic with the boiler installation caption and free quotation call to action.',
    pillar: 'Service',
    platforms: 'both',
    imageKey: '07-worcester-4000',
    caption: socialCaptions.boiler,
    notes: null,
  },
  {
    id: 'family-run-local',
    title: 'Family-run / local',
    description:
      'Family-run team photo with the Meet Whitfield Plumbing caption, for local and reliability posts.',
    pillar: 'People',
    platforms: 'both',
    imageKey: '08-family-run',
    caption: socialCaptions.meet,
    notes: null,
  },
  {
    id: 'christmas-emergency-cover',
    title: 'Christmas / emergency cover',
    description:
      'Team photo with the Merry Christmas and emergency cover caption. No sales post.',
    pillar: 'People',
    platforms: 'both',
    imageKey: '15-christmas-team',
    caption: socialCaptions.christmas,
    notes: null,
  },
  {
    id: 'new-year-tip',
    title: 'New Year tip',
    description:
      'Engineer photo with the Happy New Year frozen-pipes tip caption.',
    pillar: 'Tips',
    platforms: 'both',
    imageKey: '16-new-year-engineer',
    caption: socialCaptions.newYear,
    notes: null,
  },
]

/** Posts go out at 9am or earlier: 07:30 weekdays, 09:00 weekends. */
export function defaultTimeForDate(date: string): string {
  const day = new Date(`${date}T12:00:00`).getDay()
  return day === 0 || day === 6 ? '09:00' : '07:30'
}

/** A new, unsaved post from a template, ready to open in the editor. */
export function postFromTemplate(
  template: SocialTemplate,
  date: string,
  id: number,
): SocialPost {
  return {
    id,
    date,
    time: defaultTimeForDate(date),
    title: template.title,
    pillar: template.pillar,
    platforms: template.platforms,
    status: 'ready',
    caption: template.caption,
    imageKey: template.imageKey,
    notes: template.notes,
  }
}

const toDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`

/**
 * The next day from tomorrow onwards with no post already on it.
 * Used by the templates' Add button (the touch-friendly alternative
 * to dragging onto the calendar); the editor still lets staff change
 * the date before saving.
 */
export function nextFreeDate(posts: SocialPost[], from = new Date()): string {
  const taken = new Set(posts.map((post) => post.date))
  const candidate = new Date(from)
  candidate.setDate(candidate.getDate() + 1)
  while (taken.has(toDateString(candidate))) {
    candidate.setDate(candidate.getDate() + 1)
  }
  return toDateString(candidate)
}
