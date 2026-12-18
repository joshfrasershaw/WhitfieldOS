export type SocialPlatforms = 'facebook' | 'both'
export type SocialStatus = 'ready' | 'needs-content' | 'scheduled' | 'posted'

export interface SocialPost {
  id: number
  date: string
  time: string
  title: string
  pillar: string
  platforms: SocialPlatforms
  status: SocialStatus
  caption: string
  imageKey: string | null
  notes: string | null
}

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

export const socialImageSrc = (imageKey: string | null) =>
  imageKey ? `/social/${imageKey}.jpg` : null

const review = `🔥 CUSTOMER REVIEWS
Serving Shropshire for over 10 years with 500+ Five Star Reviews

✅ Rated 9.9/10 on Checkatrade (325 reviews)
✅ Rated 4.7/5 on Google (282 reviews)
✅ Rated 5/5 on Facebook (40+ reviews)

Read them all:
www.WhitfieldPlumbing.co.uk/Reviews`

const meet = `Meet Whitfield Plumbing - Shropshire's most trusted family business.

👨‍👩‍👧‍👦 Family run for over 10 years
💪 Expert team with decades of combined experience
🏆 Trusted by thousands of happy customers
🏆 Rated 9.9/10 on Checkatrade

Call us today: 01743 624123`

const servicing = `🔥 CENTRAL HEATING SERVICING 🔥

Servicing all makes & models:
- Gas Boilers
- Oil Boilers
- LPG Systems

Rated 9.9/10 on Checkatrade
Rated 4.7/5 on Google

Call 01743 624123
www.WhitfieldPlumbing.co.uk`

const boiler = `Need a new boiler? Current boiler old or inefficient?

 BOILER INSTALLATION WITH 10 YEAR PARTS & LABOUR GUARANTEE 

Family run business serving Shropshire for over 10 years with 500+ Five Star Reviews.

✅ Rated 9.9/10 on Checkatrade
✅ Rated 4.7/5 on Google

☎ Call 01743 624123 for a FREE quotation
www.WhitfieldPlumbing.co.uk`

const join = `🔥 JOIN THE WHITFIELD TEAM 🔥

We're always interested in hearing from good people who would like to build a career with Whitfield.

We recruit for:
🔥 Experienced plumbing and heating engineers
🔥 Gas and oil engineers
🔥 Air-conditioning engineers
🔥 Apprentices
🔥 Office & customer-service roles

Competitive pay, quality vehicles, genuine progression.

View vacancies: www.WhitfieldPlumbing.co.uk
#WhitfieldPlumbing #ShropshireJobs`

const christmas = `Merry Christmas from all of us at Whitfield 🎄

Thank you to every customer across Shropshire who has trusted us in their home this year. We hope your day is warm, cosy and trouble-free.

If the worst happens — no heating, a burst pipe, a leak you can't stop — we're on emergency cover as always: 01743 624123.

#MerryChristmas #Shrewsbury #WhitfieldPlumbing`

const newYear = `Happy New Year, Shropshire 🎉

Cold snap on the way? Three quick checks to keep frozen pipes at bay:

1. Keep the heating ticking over on a low setting, even if you're away.
2. Lag any exposed pipework in lofts, garages and outside walls.
3. Know where your stop tap is — and check it turns.

Pipe already frozen or burst? Turn the stop tap off and call us on 01743 624123. We're 24/7, all year.

#FrozenPipes #Shropshire #WhitfieldPlumbing`

const radiator = `Cold at the top, warm at the bottom? Your radiator needs bleeding.

Heating off, key in the valve, towel underneath, turn slowly until the hiss stops and water appears. Then check the boiler pressure and top it back up to around 1–1.5 bar.

Still cold spots, sludge or one radiator that never behaves? That's a job for us. Call 01743 624123 for free advice.

#HeatingTips #Shrewsbury #WhitfieldPlumbing`

/**
 * Approved caption texts, shared by the seed schedule and the post
 * templates in socialTemplates.ts so the two never drift apart.
 */
export const socialCaptions = {
  review,
  meet,
  servicing,
  boiler,
  join,
  christmas,
  newYear,
  radiator,
}

type SeedRow = [
  number,
  string,
  string,
  string,
  string,
  SocialPlatforms,
  SocialStatus,
  string,
  string,
  string | null,
]

const awaiting = 'Awaiting approval to schedule.'

const seedRows: SeedRow[] = [
  [
    29,
    '2026-12-18',
    '09:45',
    'Google review — Sara R.',
    'Review',
    'both',
    'posted',
    review,
    '00-google-review-sara-r-today',
    'Posted on Facebook on 18 December. Still to post on Instagram once it is connected.',
  ],
  [
    1,
    '2026-12-19',
    '09:00',
    'Engineer in town',
    'People',
    'both',
    'scheduled',
    meet,
    '05-engineer-in-town',
    null,
  ],
  [
    2,
    '2026-12-20',
    '09:00',
    'Meet the team',
    'People',
    'facebook',
    'scheduled',
    meet,
    '02-meet-the-team',
    null,
  ],
  [
    3,
    '2026-12-21',
    '07:30',
    'Google review — Diane B.',
    'Review',
    'both',
    'scheduled',
    review,
    '01-google-review-diane-b',
    null,
  ],
  [
    4,
    '2026-12-22',
    '07:30',
    'Boiler servicing',
    'Service',
    'facebook',
    'scheduled',
    servicing,
    '03-boiler-servicing',
    null,
  ],
  [
    5,
    '2026-12-23',
    '07:30',
    'Checkatrade review — faultless service',
    'Review',
    'both',
    'scheduled',
    review,
    '04-checkatrade-review',
    null,
  ],
  [
    6,
    '2026-12-24',
    '07:30',
    'Checkatrade review — emergency response',
    'Review',
    'facebook',
    'scheduled',
    review,
    '14-checkatrade-review-emergency',
    'Christmas Eve angle: emergency cover over the holidays.',
  ],
  [
    30,
    '2026-12-25',
    '09:00',
    'Merry Christmas from the Whitfield team',
    'People',
    'both',
    'ready',
    christmas,
    '15-christmas-team',
    awaiting,
  ],
  [
    8,
    '2026-12-26',
    '09:00',
    'Local and reliable',
    'Local',
    'both',
    'scheduled',
    meet,
    '12-local-and-reliable',
    null,
  ],
  [
    9,
    '2026-12-27',
    '09:00',
    'Family-run since 2013',
    'People',
    'facebook',
    'scheduled',
    meet,
    '08-family-run',
    null,
  ],
  [
    10,
    '2026-12-28',
    '07:30',
    'Google review — Rob P.',
    'Review',
    'both',
    'scheduled',
    review,
    '06-google-review-rob-p',
    null,
  ],
  [
    11,
    '2026-12-29',
    '07:30',
    'Worcester 4000 boiler',
    'Service',
    'facebook',
    'scheduled',
    boiler,
    '07-worcester-4000',
    null,
  ],
  [
    12,
    '2026-12-30',
    '07:30',
    'Craft detail — brass cistern',
    'People',
    'both',
    'scheduled',
    meet,
    '11-craft-detail',
    null,
  ],
  [
    13,
    '2026-12-31',
    '07:30',
    'Join the team',
    'Recruitment',
    'facebook',
    'scheduled',
    join,
    '10-join-the-team',
    null,
  ],
  [
    14,
    '2027-01-01',
    '09:00',
    'Happy New Year — frozen pipes tip',
    'Tips',
    'both',
    'ready',
    newYear,
    '16-new-year-engineer',
    awaiting,
  ],
  [
    15,
    '2027-01-02',
    '09:00',
    'Checkatrade review — air conditioning, Telford',
    'Review',
    'both',
    'scheduled',
    review,
    '13-checkatrade-review-aircon',
    'Planning-ahead angle: book air conditioning in winter, beat the summer rush.',
  ],
  [
    16,
    '2027-01-03',
    '09:00',
    'Sunday tip — bleeding your radiators',
    'Tips',
    'facebook',
    'ready',
    radiator,
    '07-worcester-4000',
    awaiting,
  ],
  [
    17,
    '2027-01-04',
    '07:30',
    'Google review — Dot L.',
    'Review',
    'both',
    'scheduled',
    review,
    '09-google-review-dot-l',
    null,
  ],
  [
    18,
    '2027-01-05',
    '07:30',
    'Meet the team',
    'People',
    'facebook',
    'ready',
    meet,
    '02-meet-the-team',
    awaiting,
  ],
  [
    19,
    '2027-01-06',
    '07:30',
    'Boiler servicing',
    'Service',
    'both',
    'ready',
    servicing,
    '03-boiler-servicing',
    awaiting,
  ],
  [
    20,
    '2027-01-07',
    '07:30',
    'Join the Whitfield team',
    'Recruitment',
    'facebook',
    'ready',
    join,
    '10-join-the-team',
    awaiting,
  ],
  [
    21,
    '2027-01-08',
    '07:30',
    'Checkatrade review — faultless service',
    'Review',
    'both',
    'ready',
    review,
    '04-checkatrade-review',
    'Awaiting approval to schedule. A fresh five-star Checkatrade review graphic can be swapped in nearer the time.',
  ],
  [
    22,
    '2027-01-09',
    '09:00',
    'Local and reliable — 24/7 cover',
    'Local',
    'both',
    'ready',
    meet,
    '12-local-and-reliable',
    awaiting,
  ],
  [
    23,
    '2027-01-10',
    '09:00',
    'Boiler servicing',
    'Service',
    'facebook',
    'ready',
    servicing,
    '03-boiler-servicing',
    awaiting,
  ],
  [
    24,
    '2027-01-11',
    '07:30',
    'Google review — Diane B.',
    'Review',
    'both',
    'ready',
    review,
    '01-google-review-diane-b',
    'Awaiting approval to schedule. A fresh five-star Google review graphic can be swapped in nearer the time.',
  ],
  [
    25,
    '2027-01-12',
    '07:30',
    'Meet the team',
    'People',
    'facebook',
    'ready',
    meet,
    '05-engineer-in-town',
    awaiting,
  ],
  [
    26,
    '2027-01-13',
    '07:30',
    'Boiler installation',
    'Service',
    'both',
    'ready',
    boiler,
    '07-worcester-4000',
    awaiting,
  ],
  [
    27,
    '2027-01-14',
    '07:30',
    'Meet the team',
    'People',
    'facebook',
    'ready',
    meet,
    '02-meet-the-team',
    awaiting,
  ],
  [
    28,
    '2027-01-15',
    '07:30',
    'Family-run since 2013',
    'People',
    'both',
    'ready',
    meet,
    '08-family-run',
    awaiting,
  ],
]

export const seedSocialPosts: SocialPost[] = seedRows.map(
  ([
    id,
    date,
    time,
    title,
    pillar,
    platforms,
    status,
    caption,
    imageKey,
    notes,
  ]) => ({
    id,
    date,
    time,
    title,
    pillar,
    platforms,
    status,
    caption,
    imageKey,
    notes,
  }),
)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function parseSocialPosts(raw: unknown): SocialPost[] | null {
  if (!Array.isArray(raw)) return null
  const posts: SocialPost[] = []
  for (const item of raw) {
    if (!isRecord(item)) return null
    const {
      id,
      date,
      time,
      title,
      pillar,
      platforms,
      status,
      caption,
      imageKey,
      notes,
    } = item
    if (
      typeof id !== 'number' ||
      typeof date !== 'string' ||
      typeof time !== 'string' ||
      typeof title !== 'string' ||
      typeof pillar !== 'string' ||
      (platforms !== 'facebook' && platforms !== 'both') ||
      (status !== 'ready' &&
        status !== 'needs-content' &&
        status !== 'scheduled' &&
        status !== 'posted') ||
      typeof caption !== 'string' ||
      (imageKey !== null && typeof imageKey !== 'string') ||
      (notes !== null && typeof notes !== 'string')
    )
      return null
    posts.push({
      id,
      date,
      time,
      title,
      pillar,
      platforms,
      status,
      caption,
      imageKey,
      notes,
    })
  }
  return posts
}

const byDateTime = (a: SocialPost, b: SocialPost) =>
  `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`) || a.id - b.id

export interface SocialGroup {
  status: SocialStatus
  label: string
  posts: SocialPost[]
}

export function groupSocialPosts(posts: SocialPost[]): SocialGroup[] {
  const groups: { status: SocialStatus; label: string }[] = [
    { status: 'ready', label: 'Awaiting approval' },
    { status: 'needs-content', label: 'Needs content' },
    { status: 'scheduled', label: 'Scheduled' },
    { status: 'posted', label: 'Posted' },
  ]
  return groups
    .map((group) => ({
      ...group,
      posts: posts.filter((p) => p.status === group.status).sort(byDateTime),
    }))
    .filter((group) => group.posts.length > 0)
}

export function upsertSocialPost(
  posts: SocialPost[],
  post: SocialPost,
): SocialPost[] {
  return posts.some((p) => p.id === post.id)
    ? posts.map((p) => (p.id === post.id ? post : p))
    : [...posts, post]
}

export function deleteSocialPost(
  posts: SocialPost[],
  id: number,
): SocialPost[] {
  return posts.filter((p) => p.id !== id)
}

export function nextSocialPostId(posts: SocialPost[]): number {
  return posts.reduce((max, p) => Math.max(max, p.id), 0) + 1
}
