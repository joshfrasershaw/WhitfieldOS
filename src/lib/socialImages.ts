import { socialImageData } from './socialImageData'

/**
 * Post image registry. Kept separate from socialSchedule.ts so pages
 * that only need schedule data (e.g. the Dashboard overview) do not
 * pull the embedded image data into their bundle chunk.
 */
export const socialImages: { key: string; label: string }[] = [
  ['00-google-review-sara-r-today', 'Google review — Sara R.'],
  ['01-google-review-diane-b', 'Google review — Diane B.'],
  ['02-meet-the-team', 'Meet the team'],
  ['03-boiler-servicing', 'Boiler servicing'],
  ['04-checkatrade-review', 'Checkatrade review'],
  ['05-engineer-in-town', 'Engineer in town'],
  ['06-google-review-rob-p', 'Google review — Rob P.'],
  ['07-worcester-4000', 'Worcester 4000 boiler'],
  ['08-family-run', 'Family-run'],
  ['09-google-review-dot-l', 'Google review — Dot L.'],
  ['10-join-the-team', 'Join the team'],
  ['11-craft-detail', 'Craft detail'],
  ['12-local-and-reliable', 'Local and reliable'],
  ['13-checkatrade-review-aircon', 'Checkatrade review — air conditioning'],
  ['14-checkatrade-review-emergency', 'Checkatrade review — emergency'],
  ['15-christmas-team', 'Christmas team'],
  ['16-new-year-engineer', 'New Year engineer'],
].map(([key, label]) => ({ key, label }))

// Images are embedded as data URIs (see scripts/social-image-data.mjs)
// so the scheduler ships as text with no binary assets to deploy.
export const socialImageSrc = (imageKey: string | null) =>
  imageKey ? (socialImageData[imageKey] ?? null) : null
